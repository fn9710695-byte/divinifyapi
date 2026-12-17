import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, eq } from 'drizzle-orm';
import { AuthUser } from '../common/auth';
import { PG, badRequest, conflict, forbidden, pgCode, unauthorized } from '../common/errors';
import { BookingsService } from '../bookings/bookings.service';
import { DB, Database, Tx } from '../db/db.module';
import { payments, webhookEvents } from '../db/schema';
import { GivingService } from '../giving/giving.service';
import { OrdersService } from '../orders/orders.service';
import { RazorpayClient, verifyCheckoutSignature, verifyWebhookSignature } from './razorpay.client';

export type Purpose = 'BOOKING' | 'ORDER' | 'DONATION';

interface CapturedPayment {
  orderId: string;
  paymentId: string;
  amount: number;
}

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger('Payments');

  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly razorpay: RazorpayClient,
    private readonly config: ConfigService,
    private readonly bookings: BookingsService,
    private readonly orders: OrdersService,
    private readonly giving: GivingService,
  ) {}

  /** Look up what is being paid for, check it belongs to the payer and is unpaid. */
  private async payable(purpose: Purpose, referenceId: string, user: AuthUser): Promise<number> {
    if (purpose === 'BOOKING') {
      const b = await this.bookings.get(referenceId);
      if (b.customerId !== user.id) throw forbidden('Not your booking');
      if (b.status !== 'AWAITING_PAYMENT') throw conflict('This booking is not awaiting payment');
      return b.amountPaise;
    }
    if (purpose === 'ORDER') {
      const o = await this.orders.get(referenceId);
      if (o.customerId !== user.id) throw forbidden('Not your order');
      if (o.status !== 'AWAITING_PAYMENT') throw conflict('This order is not awaiting payment');
      return o.totalPaise;
    }
    const d = await this.giving.get(referenceId);
    if (d.donorId !== user.id) throw forbidden('Not your donation');
    if (d.status !== 'AWAITING_PAYMENT') throw conflict('This donation is not awaiting payment');
    return d.amountPaise;
  }

  /** Create a Razorpay order for checkout. The amount always comes from our records. */
  async createCheckout(purpose: Purpose, referenceId: string, user: AuthUser) {
    const amount = await this.payable(purpose, referenceId, user);
    const providerOrder = await this.razorpay.createOrder(amount, `${purpose}:${referenceId}`, {
      purpose,
      referenceId,
    });
    await this.db.insert(payments).values({
      purpose,
      referenceId,
      amountPaise: amount,
      providerOrderId: providerOrder.id,
    });
    return {
      keyId: this.razorpay.keyId ?? 'rzp_dev',
      providerOrderId: providerOrder.id,
      amountPaise: amount,
      currency: 'INR',
      devMode: this.razorpay.devMode,
    };
  }

  /** Razorpay webhook. Verified, idempotent, and applied in one transaction. */
  async handleWebhook(rawBody: Buffer | undefined, signature: string | undefined, eventId: string | undefined) {
    const secret = this.config.get<string>('RAZORPAY_WEBHOOK_SECRET');
    if (!secret) throw unauthorized('Webhook secret not configured');
    if (!rawBody || !signature || !verifyWebhookSignature(rawBody, signature, secret)) {
      throw unauthorized('Invalid webhook signature');
    }
    const event = JSON.parse(rawBody.toString('utf8'));
    const id = eventId ?? `${event.event}:${event.payload?.payment?.entity?.id}`;

    return this.db.transaction(async (tx) => {
      try {
        await tx.insert(webhookEvents).values({ id, provider: 'razorpay', type: event.event });
      } catch (err) {
        if (pgCode(err) === PG.UNIQUE_VIOLATION) return { ok: true, duplicate: true };
        throw err;
      }

      if (event.event === 'payment.captured' || event.event === 'order.paid') {
        const p = event.payload.payment.entity;
        await this.applyCapture(tx, { orderId: p.order_id, paymentId: p.id, amount: p.amount });
      } else if (event.event === 'payment.failed') {
        const p = event.payload.payment.entity;
        await tx.update(payments).set({ status: 'FAILED' }).where(eq(payments.providerOrderId, p.order_id));
      }
      return { ok: true };
    });
  }

  /**
   * Checkout callback from the app. Verifying here gives the user an instant
   * result; the webhook remains the source of truth and is idempotent with it.
   */
  async verifyCheckout(orderId: string, paymentId: string, signature: string) {
    const keySecret = this.config.get<string>('RAZORPAY_KEY_SECRET');
    if (!keySecret) throw badRequest('Checkout verification needs Razorpay keys');
    if (!verifyCheckoutSignature(orderId, paymentId, signature, keySecret)) {
      throw unauthorized('Invalid checkout signature');
    }
    // A Razorpay order's amount is fixed when it is created, so a valid
    // signature proves our stored amount was paid.
    const [p] = await this.db.select().from(payments).where(eq(payments.providerOrderId, orderId));
    if (!p) throw badRequest('Unknown order');
    await this.db.transaction((tx) => this.applyCapture(tx, { orderId, paymentId, amount: p.amountPaise }));
    return { ok: true };
  }

  /** Dev mode only: mark a checkout as paid without Razorpay. */
  async devCapture(providerOrderId: string) {
    if (!this.razorpay.devMode || this.config.get('APP_ENV') === 'production') {
      throw forbidden('Only available in development without Razorpay keys');
    }
    const [p] = await this.db.select().from(payments).where(eq(payments.providerOrderId, providerOrderId));
    if (!p) throw badRequest('Unknown order');
    await this.db.transaction((tx) =>
      this.applyCapture(tx, { orderId: providerOrderId, paymentId: `pay_dev_${p.id.slice(0, 8)}`, amount: p.amountPaise }),
    );
    return { ok: true };
  }

  private async applyCapture(tx: Tx, captured: CapturedPayment) {
    const [p] = await tx
      .select()
      .from(payments)
      .where(eq(payments.providerOrderId, captured.orderId))
      .for('update');
    if (!p) {
      this.logger.warn(`Capture for unknown order ${captured.orderId}`);
      return;
    }
    if (p.status === 'CAPTURED') return; // already applied
    if (p.amountPaise !== captured.amount) {
      throw badRequest(`Captured ${captured.amount} but expected ${p.amountPaise}`);
    }

    await tx
      .update(payments)
      .set({ status: 'CAPTURED', providerPaymentId: captured.paymentId })
      .where(and(eq(payments.id, p.id)));

    if (p.purpose === 'BOOKING') {
      await this.bookings.transition(tx, p.referenceId, 'PAYMENT_CAPTURED', null, `payment ${captured.paymentId}`);
    } else if (p.purpose === 'ORDER') {
      await this.orders.onPaymentCaptured(tx, p.referenceId, p.amountPaise);
    } else {
      await this.giving.onPaymentCaptured(tx, p.referenceId, p.amountPaise);
    }
  }
}
