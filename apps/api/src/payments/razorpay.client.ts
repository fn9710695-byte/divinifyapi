import { Global, Injectable, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomUUID, timingSafeEqual } from 'crypto';

export interface ProviderOrder {
  id: string;
  amount: number;
  currency: string;
}

/** Constant-time comparison of two hex HMAC signatures. */
export function safeEqualHex(a: string, b: string): boolean {
  const ab = Buffer.from(a, 'hex');
  const bb = Buffer.from(b, 'hex');
  return ab.length === bb.length && ab.length > 0 && timingSafeEqual(ab, bb);
}

/** Webhook signature: HMAC-SHA256 of the raw body with the webhook secret. */
export function verifyWebhookSignature(rawBody: Buffer | string, signature: string, secret: string) {
  const expected = createHmac('sha256', secret).update(rawBody).digest('hex');
  return safeEqualHex(expected, signature);
}

/** Checkout signature: HMAC-SHA256 of "<order_id>|<payment_id>" with the key secret. */
export function verifyCheckoutSignature(
  orderId: string,
  paymentId: string,
  signature: string,
  keySecret: string,
) {
  const expected = createHmac('sha256', keySecret).update(`${orderId}|${paymentId}`).digest('hex');
  return safeEqualHex(expected, signature);
}

/**
 * Thin Razorpay REST client. With no keys configured (local development) it
 * returns fake order ids so the rest of the flow can be exercised end to end.
 */
@Injectable()
export class RazorpayClient {
  private readonly logger = new Logger('Razorpay');

  constructor(private readonly config: ConfigService) {}

  get keyId(): string | undefined {
    return this.config.get('RAZORPAY_KEY_ID') || undefined;
  }

  get devMode(): boolean {
    return !this.keyId;
  }

  private authHeader() {
    const id = this.config.getOrThrow<string>('RAZORPAY_KEY_ID');
    const secret = this.config.getOrThrow<string>('RAZORPAY_KEY_SECRET');
    return `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`;
  }

  async createOrder(amountPaise: number, receipt: string, notes: Record<string, string>): Promise<ProviderOrder> {
    if (this.devMode) {
      return { id: `order_dev_${randomUUID().replace(/-/g, '')}`, amount: amountPaise, currency: 'INR' };
    }
    const res = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: { authorization: this.authHeader(), 'content-type': 'application/json' },
      body: JSON.stringify({ amount: amountPaise, currency: 'INR', receipt: receipt.slice(0, 40), notes }),
    });
    if (!res.ok) throw new Error(`Razorpay order failed: ${res.status} ${await res.text()}`);
    return (await res.json()) as ProviderOrder;
  }

  async refund(paymentId: string, amountPaise: number): Promise<void> {
    if (this.devMode) {
      this.logger.warn(`Dev mode: pretending to refund ${amountPaise} paise on ${paymentId}`);
      return;
    }
    const res = await fetch(`https://api.razorpay.com/v1/payments/${paymentId}/refund`, {
      method: 'POST',
      headers: { authorization: this.authHeader(), 'content-type': 'application/json' },
      body: JSON.stringify({ amount: amountPaise, speed: 'normal' }),
    });
    if (!res.ok) throw new Error(`Razorpay refund failed: ${res.status} ${await res.text()}`);
  }
}

@Global()
@Module({ providers: [RazorpayClient], exports: [RazorpayClient] })
export class RazorpayModule {}
