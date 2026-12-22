import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  BookingAction,
  BookingStatus,
  applyBps,
  commissionBpsFor,
  nextBookingStatus,
} from '@divinifyy/shared';
import { randomInt } from 'crypto';
import { and, desc, eq, lt, sql } from 'drizzle-orm';
import { AuthUser } from '../common/auth';
import { PG, badRequest, conflict, forbidden, notFound, pgCode } from '../common/errors';
import { DB, Database, Tx } from '../db/db.module';
import { bookingEvents, bookings, listings, payments, scholars, users } from '../db/schema';
import { Accounts, LedgerService } from '../ledger/ledger.service';
import { ListingsService } from '../listings/listings.service';
import { RazorpayClient } from '../payments/razorpay.client';

/** An unpaid booking holds the slot for this long, then is released. */
export const UNPAID_HOLD_MINUTES = 10;
/** Money is paid out this long after completion, unless a dispute is raised. */
export const DISPUTE_WINDOW_HOURS = 48;
/** A customer may report a no-show this long after the start time. */
export const NO_SHOW_GRACE_MINUTES = 30;
/** Reliability points a scholar loses for a no-show (score starts at 100). */
export const NO_SHOW_PENALTY = 20;

type Actor = 'CUSTOMER' | 'SCHOLAR' | 'ADMIN';

/** Who may perform each action. SETTLE and REFUND are for admins and jobs. */
const ACTION_ACTORS: Record<BookingAction, Actor[]> = {
  PAYMENT_CAPTURED: [],
  SCHOLAR_ACCEPT: ['SCHOLAR'],
  SCHOLAR_DECLINE: ['SCHOLAR'],
  SCHOLAR_EN_ROUTE: ['SCHOLAR'],
  START: ['SCHOLAR'],
  COMPLETE: ['SCHOLAR'],
  SCHOLAR_CANCEL: ['SCHOLAR'],
  CUSTOMER_CANCEL: ['CUSTOMER'],
  RAISE_DISPUTE: ['CUSTOMER'],
  MARK_NO_SHOW: ['CUSTOMER', 'ADMIN'],
  SETTLE: ['ADMIN'],
  REFUND: ['ADMIN'],
};

function code4() {
  return String(randomInt(0, 10_000)).padStart(4, '0');
}

@Injectable()
export class BookingsService {
  private readonly logger = new Logger('Bookings');

  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly ledger: LedgerService,
    private readonly listings: ListingsService,
    private readonly razorpay: RazorpayClient,
  ) {}

  /** Release slots held by bookings that were never paid. */
  async expireStaleUnpaid(tx: Tx = this.db) {
    const cutoff = new Date(Date.now() - UNPAID_HOLD_MINUTES * 60 * 1000);
    const stale = await tx
      .update(bookings)
      .set({ status: 'CANCELLED_BY_CUSTOMER' })
      .where(and(eq(bookings.status, 'AWAITING_PAYMENT'), lt(bookings.createdAt, cutoff)))
      .returning({ id: bookings.id });
    for (const b of stale) {
      await tx.insert(bookingEvents).values({
        bookingId: b.id,
        action: 'EXPIRE_UNPAID',
        fromStatus: 'AWAITING_PAYMENT',
        toStatus: 'CANCELLED_BY_CUSTOMER',
        note: `Not paid within ${UNPAID_HOLD_MINUTES} minutes`,
      });
    }
    return stale.length;
  }

  async create(customerId: string, input: { listingId: string; startsAt: Date; address?: string }) {
    const { listing, store } = await this.listings.getWithStore(input.listingId);
    if (listing.status !== 'LIVE') throw badRequest('This listing is not available');
    if (!['SERVICE', 'CONSULTATION', 'CLASS'].includes(listing.type)) {
      throw badRequest('Products are bought through orders, not bookings');
    }
    if (input.startsAt.getTime() < Date.now() + 15 * 60 * 1000) {
      throw badRequest('Bookings must start at least 15 minutes from now');
    }

    const [scholar] = await this.db.select().from(scholars).where(eq(scholars.id, store.scholarId));
    if (!scholar || scholar.verificationStatus !== 'APPROVED') throw badRequest('Scholar is not available');
    if (scholar.userId === customerId) throw badRequest('You cannot book yourself');
    if (input.address && !(scholar.homeVisitsAllowed && scholar.policeVerified)) {
      throw badRequest('This scholar does not offer home visits');
    }

    const endsAt = new Date(input.startsAt.getTime() + (listing.durationMinutes ?? 60) * 60 * 1000);

    return this.db.transaction(async (tx) => {
      await this.expireStaleUnpaid(tx);
      try {
        const [b] = await tx
          .insert(bookings)
          .values({
            customerId,
            scholarId: scholar.id,
            listingId: listing.id,
            startsAt: input.startsAt,
            endsAt,
            address: input.address,
            amountPaise: listing.pricePaise,
            commissionBps: commissionBpsFor(store.plan, listing.type),
            startCode: code4(),
            endCode: code4(),
          })
          .returning();
        return b;
      } catch (err) {
        if (pgCode(err) === PG.EXCLUSION_VIOLATION) throw conflict('That time is no longer available');
        throw err;
      }
    });
  }

  async get(id: string, tx: Tx = this.db) {
    const [b] = await tx.select().from(bookings).where(eq(bookings.id, id));
    if (!b) throw notFound('Booking');
    return b;
  }

  /** Customers see their start/end codes; scholars must be told them in person. */
  private view(b: typeof bookings.$inferSelect, as: Actor) {
    if (as === 'SCHOLAR') {
      const { startCode: _s, endCode: _e, ...rest } = b;
      return rest;
    }
    return b;
  }

  async getForUser(id: string, user: AuthUser) {
    const b = await this.get(id);
    const actor = await this.actorFor(b, user);
    return this.view(b, actor);
  }

  async forCustomer(customerId: string) {
    return this.db
      .select()
      .from(bookings)
      .where(eq(bookings.customerId, customerId))
      .orderBy(desc(bookings.startsAt));
  }

  async forScholarUser(userId: string) {
    const [s] = await this.db.select().from(scholars).where(eq(scholars.userId, userId));
    if (!s) throw notFound('Scholar profile');
    // With the service name, and the customer's name and phone for arranging the visit.
    const rows = await this.db
      .select({ b: bookings, listingTitle: listings.title, listingType: listings.type, customerName: users.name, customerPhone: users.phone })
      .from(bookings)
      .innerJoin(listings, eq(listings.id, bookings.listingId))
      .innerJoin(users, eq(users.id, bookings.customerId))
      .where(eq(bookings.scholarId, s.id))
      .orderBy(desc(bookings.startsAt));
    return rows.map(({ b, ...extra }) => ({ ...this.view(b, 'SCHOLAR'), ...extra }));
  }

  private async actorFor(b: typeof bookings.$inferSelect, user: AuthUser): Promise<Actor> {
    if (b.customerId === user.id) return 'CUSTOMER';
    const [s] = await this.db.select({ userId: scholars.userId }).from(scholars).where(eq(scholars.id, b.scholarId));
    if (s?.userId === user.id) return 'SCHOLAR';
    if (user.roles.includes('ADMIN')) return 'ADMIN';
    throw forbidden('Not your booking');
  }

  /** Apply a user action to a booking. */
  async act(id: string, user: AuthUser, action: BookingAction, code?: string, note?: string) {
    const b = await this.get(id);
    const actor = await this.actorFor(b, user);
    if (!ACTION_ACTORS[action].includes(actor)) throw forbidden(`${actor} cannot ${action}`);

    if (action === 'START' && code !== b.startCode) throw badRequest('Incorrect start code');
    if (action === 'COMPLETE' && code !== b.endCode) throw badRequest('Incorrect end code');
    if (action === 'MARK_NO_SHOW' && actor === 'CUSTOMER') {
      const allowedFrom = b.startsAt.getTime() + NO_SHOW_GRACE_MINUTES * 60 * 1000;
      if (Date.now() < allowedFrom) throw badRequest(`You can report a no-show ${NO_SHOW_GRACE_MINUTES} minutes after the start time`);
    }

    const updated = await this.db.transaction((tx) => this.transition(tx, id, action, user.id, note));

    // A no-show is refunded in full straight away.
    if (updated.status === 'NO_SHOW') {
      await this.db
        .update(scholars)
        .set({ reliabilityScore: sql`GREATEST(${scholars.reliabilityScore} - ${NO_SHOW_PENALTY}, 0)` })
        .where(eq(scholars.id, b.scholarId));
      await this.refund(id, null, 'No-show: full refund');
      return this.view(await this.get(id), actor);
    }
    // Cancellations of paid bookings are refunded under the cancellation policy (full refund here).
    if (
      (updated.status === 'CANCELLED_BY_CUSTOMER' || updated.status === 'CANCELLED_BY_SCHOLAR') &&
      b.status !== 'AWAITING_PAYMENT'
    ) {
      await this.refund(id, null, 'Cancelled');
      return this.view(await this.get(id), actor);
    }
    return this.view(updated, actor);
  }

  /**
   * The only place a booking's status changes. Locks the row, checks the edge
   * against the shared state machine, records the event and any ledger effect.
   */
  async transition(tx: Tx, id: string, action: BookingAction, actorId: string | null, note?: string) {
    const [b] = await tx.select().from(bookings).where(eq(bookings.id, id)).for('update');
    if (!b) throw notFound('Booking');
    const to: BookingStatus = nextBookingStatus(b.status, action);

    const [updated] = await tx.update(bookings).set({ status: to }).where(eq(bookings.id, id)).returning();
    await tx.insert(bookingEvents).values({
      bookingId: id,
      action,
      fromStatus: b.status,
      toStatus: to,
      actorId,
      note,
    });

    if (action === 'PAYMENT_CAPTURED') {
      await this.ledger.post(
        {
          description: 'Booking paid: money held until the service is delivered',
          reference: `booking:${id}`,
          lines: [
            { account: Accounts.pspClearing('OPERATING'), debit: b.amountPaise },
            { account: Accounts.customerFundsHeld(), credit: b.amountPaise },
          ],
        },
        tx,
      );
    }

    if (action === 'SETTLE') {
      // Charged at the rate recorded when the booking was made, not today's plan.
      const commission = applyBps(b.amountPaise, b.commissionBps);
      await this.ledger.post(
        {
          description: 'Booking settled: scholar share and platform commission',
          reference: `booking:${id}`,
          lines: [
            { account: Accounts.customerFundsHeld(), debit: b.amountPaise },
            { account: Accounts.scholarPayable(b.scholarId), credit: b.amountPaise - commission },
            ...(commission > 0 ? [{ account: Accounts.commissionRevenue(), credit: commission }] : []),
          ],
        },
        tx,
      );
    }

    if (action === 'REFUND') {
      await this.ledger.post(
        {
          description: 'Booking refunded to customer',
          reference: `booking:${id}`,
          lines: [
            { account: Accounts.customerFundsHeld(), debit: b.amountPaise },
            { account: Accounts.pspClearing('OPERATING'), credit: b.amountPaise },
          ],
        },
        tx,
      );
    }

    return updated;
  }

  /** Refund in the ledger first, then ask the provider. */
  async refund(id: string, actorId: string | null, note: string) {
    const b = await this.db.transaction((tx) => this.transition(tx, id, 'REFUND', actorId, note));
    const [p] = await this.db
      .select()
      .from(payments)
      .where(and(eq(payments.purpose, 'BOOKING'), eq(payments.referenceId, id), eq(payments.status, 'CAPTURED')));
    if (p?.providerPaymentId) {
      try {
        await this.razorpay.refund(p.providerPaymentId, b.amountPaise);
        await this.db.update(payments).set({ status: 'REFUNDED' }).where(eq(payments.id, p.id));
      } catch (err) {
        // The ledger already shows the refund as owed; reconciliation retries the provider call.
        this.logger.error(`Provider refund failed for booking ${id}: ${(err as Error).message}`);
      }
    }
    return b;
  }

  /** Job: pay out completed bookings whose dispute window has closed. */
  async settleDue(now = new Date()) {
    const cutoff = new Date(now.getTime() - DISPUTE_WINDOW_HOURS * 60 * 60 * 1000);
    const due = await this.db
      .select({ id: bookings.id })
      .from(bookings)
      .where(and(eq(bookings.status, 'COMPLETED'), lt(bookings.updatedAt, cutoff)));
    for (const { id } of due) {
      await this.db.transaction((tx) => this.transition(tx, id, 'SETTLE', null, 'Dispute window closed'));
    }
    return due.length;
  }
}
