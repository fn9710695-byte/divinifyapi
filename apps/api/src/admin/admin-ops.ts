import { Body, Controller, Get, HttpCode, Inject, Injectable, Logger, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsOptional, IsString, Length } from 'class-validator';
import { alias } from 'drizzle-orm/pg-core';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { ConfigService } from '@nestjs/config';
import { listedAdmins } from '../auth/auth.service';
import { AuthUser, CurrentUser, Roles } from '../common/auth';
import { PG, conflict, notFound, pgCode } from '../common/errors';
import { DB, Database } from '../db/db.module';
import {
  adminAccessRequests,
  bookings,
  listings,
  orderItems,
  orders,
  payments,
  scholars,
  storefronts,
  subOrders,
  users,
} from '../db/schema';
import { BookingsService } from '../bookings/bookings.service';
import { Accounts, LedgerService } from '../ledger/ledger.service';
import { RazorpayClient } from '../payments/razorpay.client';

const LIST_LIMIT = 100;
/** Sub-order states an admin may move to, from each state (same path a seller follows). */
const ADMIN_SUB_ORDER_FLOW: Record<string, string[]> = {
  PAID: ['ACCEPTED'],
  ACCEPTED: ['SHIPPED', 'DELIVERED'],
  SHIPPED: ['DELIVERED'],
};

class AccessRequestDto {
  @IsOptional() @IsString() @Length(0, 500) note?: string;
}
class DecisionDto {
  @IsBoolean() approve: boolean;
}
class NoteDto {
  @IsOptional() @IsString() @Length(0, 500) note?: string;
}
class SubOrderStatusDto {
  @IsIn(['ACCEPTED', 'SHIPPED', 'DELIVERED']) status: 'ACCEPTED' | 'SHIPPED' | 'DELIVERED';
}
class ListQuery {
  @IsOptional() @IsIn(['PENDING', 'APPROVED', 'REJECTED']) status?: 'PENDING' | 'APPROVED' | 'REJECTED';
}

const addAdminRole = sql`(SELECT ARRAY(SELECT DISTINCT unnest(${users.roles} || ARRAY['ADMIN']::user_role[])))`;

@Injectable()
export class AdminOpsService {
  private readonly logger = new Logger(AdminOpsService.name);

  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly ledger: LedgerService,
    private readonly razorpay: RazorpayClient,
    private readonly bookingsService: BookingsService,
    private readonly config: ConfigService,
  ) {}

  // ---------- Admin access requests ----------

  /**
   * Whether this account is an admin. Also re-checks ADMIN_EMAILS/ADMIN_PHONES,
   * so adding someone to the list works without them signing in again.
   */
  async myAccess(userId: string) {
    let [u] = await this.db.select({ roles: users.roles, email: users.email, phone: users.phone }).from(users).where(eq(users.id, userId));
    const emails = listedAdmins(this.config.get('ADMIN_EMAILS'), 'email');
    const phones = listedAdmins(this.config.get('ADMIN_PHONES'), 'phone');
    if (u && !u.roles.includes('ADMIN') && ((u.email && emails.includes(u.email)) || (u.phone && phones.includes(u.phone)))) {
      [u] = await this.db
        .update(users)
        .set({ roles: sql`(SELECT ARRAY(SELECT DISTINCT unnest(${users.roles} || ARRAY['ADMIN']::user_role[])))`, updatedAt: new Date() })
        .where(eq(users.id, userId))
        .returning({ roles: users.roles, email: users.email, phone: users.phone });
    }
    const [latest] = await this.db
      .select()
      .from(adminAccessRequests)
      .where(eq(adminAccessRequests.userId, userId))
      .orderBy(desc(adminAccessRequests.createdAt))
      .limit(1);
    // adminListSet lets the sign-in page say whether ADMIN_EMAILS reached the server at all.
    return { isAdmin: !!u?.roles.includes('ADMIN'), request: latest ?? null, adminListSet: emails.length + phones.length > 0 };
  }

  async requestAccess(userId: string, note?: string) {
    const mine = await this.myAccess(userId);
    if (mine.isAdmin) throw conflict('You are already an admin');
    if (mine.request?.status === 'PENDING') return mine.request;
    try {
      const [r] = await this.db.insert(adminAccessRequests).values({ userId, note: note?.trim() || null }).returning();
      return r;
    } catch (err) {
      if (pgCode(err) === PG.UNIQUE_VIOLATION) return (await this.myAccess(userId)).request;
      throw err;
    }
  }

  listAccessRequests(status: 'PENDING' | 'APPROVED' | 'REJECTED' = 'PENDING') {
    return this.db
      .select({
        id: adminAccessRequests.id,
        status: adminAccessRequests.status,
        note: adminAccessRequests.note,
        createdAt: adminAccessRequests.createdAt,
        decidedAt: adminAccessRequests.decidedAt,
        userId: users.id,
        email: users.email,
        phone: users.phone,
        name: users.name,
      })
      .from(adminAccessRequests)
      .innerJoin(users, eq(users.id, adminAccessRequests.userId))
      .where(eq(adminAccessRequests.status, status))
      .orderBy(desc(adminAccessRequests.createdAt))
      .limit(LIST_LIMIT);
  }

  async decideAccess(id: string, approve: boolean, adminId: string) {
    return this.db.transaction(async (tx) => {
      const [r] = await tx.select().from(adminAccessRequests).where(eq(adminAccessRequests.id, id)).for('update');
      if (!r) throw notFound('Request');
      if (r.status !== 'PENDING') throw conflict('This request has already been decided');
      const [decided] = await tx
        .update(adminAccessRequests)
        .set({ status: approve ? 'APPROVED' : 'REJECTED', decidedBy: adminId, decidedAt: new Date() })
        .where(eq(adminAccessRequests.id, id))
        .returning();
      if (approve) {
        await tx.update(users).set({ roles: addAdminRole, updatedAt: new Date() }).where(eq(users.id, r.userId));
      }
      return decided;
    });
  }

  // ---------- Orders ----------

  async listOrders() {
    const rows = await this.db
      .select({
        id: orders.id,
        status: orders.status,
        totalPaise: orders.totalPaise,
        shippingAddress: orders.shippingAddress,
        createdAt: orders.createdAt,
        customerEmail: users.email,
        customerPhone: users.phone,
        customerName: users.name,
      })
      .from(orders)
      .innerJoin(users, eq(users.id, orders.customerId))
      .orderBy(desc(orders.createdAt))
      .limit(LIST_LIMIT);
    if (!rows.length) return [];
    const subs = await this.db
      .select({
        id: subOrders.id,
        orderId: subOrders.orderId,
        status: subOrders.status,
        grossPaise: subOrders.grossPaise,
        storeName: storefronts.name,
      })
      .from(subOrders)
      .innerJoin(storefronts, eq(storefronts.id, subOrders.storefrontId))
      .where(inArray(subOrders.orderId, rows.map((r) => r.id)));
    const items = subs.length
      ? await this.db
          .select({ subOrderId: orderItems.subOrderId, title: orderItems.title, quantity: orderItems.quantity, unitPricePaise: orderItems.unitPricePaise })
          .from(orderItems)
          .where(inArray(orderItems.subOrderId, subs.map((s) => s.id)))
      : [];
    return rows.map((o) => ({
      ...o,
      subOrders: subs
        .filter((s) => s.orderId === o.id)
        .map((s) => ({ ...s, items: items.filter((i) => i.subOrderId === s.id) })),
    }));
  }

  /** Approve a paid order: every paid part of it is accepted on the sellers' behalf. */
  async approveOrder(id: string) {
    const [o] = await this.db.select().from(orders).where(eq(orders.id, id));
    if (!o) throw notFound('Order');
    if (o.status !== 'PAID') throw conflict('Only paid orders can be approved');
    const updated = await this.db
      .update(subOrders)
      .set({ status: 'ACCEPTED', updatedAt: new Date() })
      .where(and(eq(subOrders.orderId, id), eq(subOrders.status, 'PAID')))
      .returning({ id: subOrders.id });
    if (!updated.length) throw conflict('Nothing in this order is waiting for approval');
    return { approved: updated.length };
  }

  async setSubOrderStatus(id: string, status: 'ACCEPTED' | 'SHIPPED' | 'DELIVERED') {
    const [sub] = await this.db.select().from(subOrders).where(eq(subOrders.id, id));
    if (!sub) throw notFound('Order part');
    if (!ADMIN_SUB_ORDER_FLOW[sub.status]?.includes(status)) {
      throw conflict(`Cannot move this order from ${sub.status} to ${status}`);
    }
    const [updated] = await this.db
      .update(subOrders)
      .set({ status, updatedAt: new Date() })
      .where(eq(subOrders.id, id))
      .returning();
    return updated;
  }

  /** Put reserved stock and class seats back when an order is cancelled or refunded. */
  private async releaseStock(tx: Parameters<Parameters<Database['transaction']>[0]>[0], orderId: string) {
    const lines = await tx
      .select({ listingId: orderItems.listingId, quantity: orderItems.quantity, type: listings.type })
      .from(orderItems)
      .innerJoin(subOrders, eq(subOrders.id, orderItems.subOrderId))
      .innerJoin(listings, eq(listings.id, orderItems.listingId))
      .where(eq(subOrders.orderId, orderId));
    for (const l of lines) {
      if (l.type !== 'PHYSICAL' && l.type !== 'CLASS') continue;
      const units = l.type === 'CLASS' ? 1 : l.quantity;
      await tx
        .update(listings)
        .set({ stock: sql`${listings.stock} + ${units}` })
        .where(and(eq(listings.id, l.listingId), sql`${listings.stock} IS NOT NULL`));
    }
  }

  /** Cancel an order that was never paid, and release its stock. */
  async cancelOrder(id: string) {
    return this.db.transaction(async (tx) => {
      const [o] = await tx.select().from(orders).where(eq(orders.id, id)).for('update');
      if (!o) throw notFound('Order');
      if (o.status !== 'AWAITING_PAYMENT') {
        throw conflict(o.status === 'PAID' ? 'This order is paid: refund it instead' : `This order is already ${o.status.toLowerCase()}`);
      }
      await tx.update(orders).set({ status: 'CANCELLED', updatedAt: new Date() }).where(eq(orders.id, id));
      await tx.update(subOrders).set({ status: 'CANCELLED', updatedAt: new Date() }).where(eq(subOrders.orderId, id));
      await this.releaseStock(tx, id);
      return { id, status: 'CANCELLED' as const };
    });
  }

  /**
   * Refund a paid order in full, before anything has shipped. The ledger is
   * updated first; the payment provider is then asked to return the money.
   */
  async refundOrder(id: string, adminId: string, note?: string) {
    const o = await this.db.transaction(async (tx) => {
      const [order] = await tx.select().from(orders).where(eq(orders.id, id)).for('update');
      if (!order) throw notFound('Order');
      if (order.status !== 'PAID') throw conflict('Only paid orders can be refunded');
      const subs = await tx.select().from(subOrders).where(eq(subOrders.orderId, id));
      if (subs.some((s) => !['PAID', 'ACCEPTED'].includes(s.status))) {
        throw conflict('Part of this order has already shipped or been paid out, so it cannot be refunded here');
      }
      await tx.update(orders).set({ status: 'REFUNDED', updatedAt: new Date() }).where(eq(orders.id, id));
      await tx.update(subOrders).set({ status: 'CANCELLED', updatedAt: new Date() }).where(eq(subOrders.orderId, id));
      await this.releaseStock(tx, id);
      await this.ledger.post(
        {
          description: `Order refunded to customer by admin${note ? `: ${note}` : ''}`,
          reference: `order:${id}`,
          lines: [
            { account: Accounts.customerFundsHeld(), debit: order.totalPaise },
            { account: Accounts.pspClearing('OPERATING'), credit: order.totalPaise },
          ],
        },
        tx,
      );
      return order;
    });

    const [p] = await this.db
      .select()
      .from(payments)
      .where(and(eq(payments.purpose, 'ORDER'), eq(payments.referenceId, id), eq(payments.status, 'CAPTURED')));
    if (p?.providerPaymentId) {
      try {
        await this.razorpay.refund(p.providerPaymentId, o.totalPaise);
        await this.db.update(payments).set({ status: 'REFUNDED' }).where(eq(payments.id, p.id));
      } catch (err) {
        // The ledger already shows the refund as owed; it can be retried from the Razorpay dashboard.
        this.logger.error(`Provider refund failed for order ${id} (admin ${adminId}): ${(err as Error).message}`);
      }
    }
    return { id, status: 'REFUNDED' as const };
  }

  // ---------- Bookings ----------

  listBookings() {
    const customer = alias(users, 'customer');
    return this.db
      .select({
        id: bookings.id,
        status: bookings.status,
        startsAt: bookings.startsAt,
        address: bookings.address,
        amountPaise: bookings.amountPaise,
        createdAt: bookings.createdAt,
        service: listings.title,
        scholarName: scholars.displayName,
        customerEmail: customer.email,
        customerPhone: customer.phone,
        customerName: customer.name,
      })
      .from(bookings)
      .innerJoin(listings, eq(listings.id, bookings.listingId))
      .innerJoin(scholars, eq(scholars.id, bookings.scholarId))
      .innerJoin(customer, eq(customer.id, bookings.customerId))
      .orderBy(desc(bookings.createdAt))
      .limit(LIST_LIMIT);
  }

  /** Confirm a paid booking on the scholar's behalf. */
  approveBooking(id: string, adminId: string) {
    return this.db.transaction((tx) => this.bookingsService.transition(tx, id, 'SCHOLAR_ACCEPT', adminId, 'Confirmed by admin'));
  }

  // ---------- Dashboard ----------

  async summary() {
    const count = async (q: Promise<{ n: number }[]>) => (await q)[0]?.n ?? 0;
    const n = sql<number>`count(*)::int`;
    return {
      scholarRequests: await count(this.db.select({ n }).from(scholars).where(inArray(scholars.verificationStatus, ['PENDING', 'IN_REVIEW']))),
      productReviews: await count(this.db.select({ n }).from(listings).where(eq(listings.status, 'PENDING_REVIEW'))),
      adminRequests: await count(this.db.select({ n }).from(adminAccessRequests).where(eq(adminAccessRequests.status, 'PENDING'))),
      ordersToApprove: await count(this.db.select({ n }).from(orders).where(sql`${orders.status} = 'PAID' AND EXISTS (SELECT 1 FROM ${subOrders} WHERE ${subOrders.orderId} = ${orders.id} AND ${subOrders.status} = 'PAID')`)),
      bookingsToApprove: await count(this.db.select({ n }).from(bookings).where(eq(bookings.status, 'PAID'))),
    };
  }
}

/** For anyone signed in: see or ask for admin access. */
@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin-access')
export class AdminAccessController {
  constructor(private readonly ops: AdminOpsService) {}

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.ops.myAccess(user.id);
  }

  @Post('request')
  @HttpCode(200)
  request(@CurrentUser() user: AuthUser, @Body() dto: AccessRequestDto) {
    return this.ops.requestAccess(user.id, dto.note);
  }
}

@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin')
export class AdminOpsController {
  constructor(private readonly ops: AdminOpsService) {}

  @Roles('ADMIN')
  @Get('summary')
  summary() {
    return this.ops.summary();
  }

  @Roles('ADMIN')
  @Get('access-requests')
  accessRequests(@Query() q: ListQuery) {
    return this.ops.listAccessRequests(q.status);
  }

  @Roles('ADMIN')
  @Post('access-requests/:id/decision')
  @HttpCode(200)
  decideAccess(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DecisionDto) {
    return this.ops.decideAccess(id, dto.approve, user.id);
  }

  @Roles('ADMIN')
  @Get('orders')
  orders() {
    return this.ops.listOrders();
  }

  @Roles('ADMIN')
  @Post('orders/:id/approve')
  @HttpCode(200)
  approveOrder(@Param('id', ParseUUIDPipe) id: string) {
    return this.ops.approveOrder(id);
  }

  @Roles('ADMIN')
  @Post('orders/:id/cancel')
  @HttpCode(200)
  cancelOrder(@Param('id', ParseUUIDPipe) id: string) {
    return this.ops.cancelOrder(id);
  }

  @Roles('ADMIN')
  @Post('orders/:id/refund')
  @HttpCode(200)
  refundOrder(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: NoteDto) {
    return this.ops.refundOrder(id, user.id, dto.note);
  }

  @Roles('ADMIN')
  @Post('sub-orders/:id/status')
  @HttpCode(200)
  subOrderStatus(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SubOrderStatusDto) {
    return this.ops.setSubOrderStatus(id, dto.status);
  }

  @Roles('ADMIN')
  @Get('bookings')
  bookings() {
    return this.ops.listBookings();
  }

  @Roles('ADMIN')
  @Post('bookings/:id/approve')
  @HttpCode(200)
  approveBooking(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.ops.approveBooking(id, user.id);
  }
}
