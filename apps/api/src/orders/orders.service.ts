import { Inject, Injectable } from '@nestjs/common';
import { SellerPlan, splitCommission } from '@divinifyy/shared';
import { and, desc, eq, gte, inArray, isNull, or, sql } from 'drizzle-orm';
import { badRequest, conflict, forbidden, notFound } from '../common/errors';
import { DB, Database, Tx } from '../db/db.module';
import { listings, orderItems, orders, scholars, storefronts, subOrders, users } from '../db/schema';
import { Accounts, LedgerService } from '../ledger/ledger.service';

export interface CartItem {
  listingId: string;
  quantity: number;
}

export interface PlannedSubOrder {
  storefrontId: string;
  grossPaise: number;
  commissionPaise: number;
  sellerPaise: number;
  items: { listingId: string; title: string; unitPricePaise: number; quantity: number; commissionBps: number }[];
}

type ListingRow = {
  id: string;
  storefrontId: string;
  title: string;
  pricePaise: number;
  type: 'SERVICE' | 'CONSULTATION' | 'CLASS' | 'DIGITAL' | 'PHYSICAL';
  status: string;
  plan: SellerPlan;
};

/**
 * Split a cart into one sub-order per storefront, with commission worked out
 * from each seller's plan. Pure, so it is easy to test.
 */
export function planSubOrders(items: CartItem[], rows: ListingRow[]): PlannedSubOrder[] {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const groups = new Map<string, PlannedSubOrder>();

  for (const item of items) {
    const l = byId.get(item.listingId);
    if (!l || l.status !== 'LIVE') throw badRequest(`Listing ${item.listingId} is not available`);
    // Products, and classes (each unit is one month's fee). Services are booked instead.
    if (l.type !== 'DIGITAL' && l.type !== 'PHYSICAL' && l.type !== 'CLASS') {
      throw badRequest(`"${l.title}" is a service; book it instead of adding it to the cart`);
    }
    if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 50) {
      throw badRequest('Quantity must be between 1 and 50');
    }

    const line = splitCommission(l.pricePaise * item.quantity, l.plan, l.type);
    const g = groups.get(l.storefrontId) ?? {
      storefrontId: l.storefrontId,
      grossPaise: 0,
      commissionPaise: 0,
      sellerPaise: 0,
      items: [],
    };
    g.grossPaise += line.grossPaise;
    g.commissionPaise += line.commissionPaise;
    g.sellerPaise += line.sellerPaise;
    g.items.push({
      listingId: l.id,
      title: l.title,
      unitPricePaise: l.pricePaise,
      quantity: item.quantity,
      commissionBps: line.commissionBps,
    });
    groups.set(l.storefrontId, g);
  }
  return [...groups.values()];
}

@Injectable()
export class OrdersService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly ledger: LedgerService,
  ) {}

  async create(customerId: string, items: CartItem[], shippingAddress?: string) {
    if (!items.length) throw badRequest('The cart is empty');
    const ids = [...new Set(items.map((i) => i.listingId))];
    if (ids.length !== items.length) throw badRequest('Each listing may appear only once in the cart');

    const rows = await this.db
      .select({
        id: listings.id,
        storefrontId: listings.storefrontId,
        title: listings.title,
        pricePaise: listings.pricePaise,
        type: listings.type,
        status: listings.status,
        plan: storefronts.plan,
      })
      .from(listings)
      .innerJoin(storefronts, eq(storefronts.id, listings.storefrontId))
      .where(inArray(listings.id, ids));

    const planned = planSubOrders(items, rows);
    const needsShipping = rows.some((r) => r.type === 'PHYSICAL');
    if (needsShipping && !shippingAddress) throw badRequest('A shipping address is needed for physical items');

    return this.db.transaction(async (tx) => {
      // Reserve stock atomically; fails if another buyer took the last one.
      for (const item of items) {
        const row = rows.find((r) => r.id === item.listingId)!;
        // Physical stock is per unit; a class seat is one per enrolment, however many months.
        if (row.type !== 'PHYSICAL' && row.type !== 'CLASS') continue;
        const units = row.type === 'CLASS' ? 1 : item.quantity;
        const reserved = await tx
          .update(listings)
          .set({ stock: sql`${listings.stock} - ${units}` })
          .where(and(eq(listings.id, item.listingId), or(isNull(listings.stock), gte(listings.stock, units))))
          .returning({ id: listings.id });
        if (!reserved.length) {
          throw conflict(row.type === 'CLASS' ? `"${row.title}" is full` : `Not enough stock for "${row.title}"`);
        }
      }

      const total = planned.reduce((s, p) => s + p.grossPaise, 0);
      const [order] = await tx
        .insert(orders)
        .values({ customerId, totalPaise: total, shippingAddress })
        .returning();

      for (const p of planned) {
        const [sub] = await tx
          .insert(subOrders)
          .values({
            orderId: order.id,
            storefrontId: p.storefrontId,
            grossPaise: p.grossPaise,
            commissionPaise: p.commissionPaise,
            sellerPaise: p.sellerPaise,
          })
          .returning();
        await tx.insert(orderItems).values(p.items.map((i) => ({ ...i, subOrderId: sub.id })));
      }
      return this.get(order.id, tx);
    });
  }

  async get(id: string, tx: Tx = this.db) {
    const [order] = await tx.select().from(orders).where(eq(orders.id, id));
    if (!order) throw notFound('Order');
    const subs = await tx.select().from(subOrders).where(eq(subOrders.orderId, id));
    const items = subs.length
      ? await tx.select().from(orderItems).where(inArray(orderItems.subOrderId, subs.map((s) => s.id)))
      : [];
    return {
      ...order,
      subOrders: subs.map((s) => ({ ...s, items: items.filter((i) => i.subOrderId === s.id) })),
    };
  }

  async getForCustomer(id: string, customerId: string) {
    const o = await this.get(id);
    if (o.customerId !== customerId) throw forbidden('Not your order');
    return o;
  }

  async forCustomer(customerId: string) {
    return this.db.select().from(orders).where(eq(orders.customerId, customerId)).orderBy(desc(orders.createdAt));
  }

  /** Called by payments when the whole cart has been paid for. */
  async onPaymentCaptured(tx: Tx, orderId: string, amountPaise: number) {
    const [o] = await tx.select().from(orders).where(eq(orders.id, orderId)).for('update');
    if (!o) throw notFound('Order');
    if (o.status !== 'AWAITING_PAYMENT') return; // already applied
    if (o.totalPaise !== amountPaise) throw badRequest('Captured amount does not match the order');

    await tx.update(orders).set({ status: 'PAID' }).where(eq(orders.id, orderId));
    await tx.update(subOrders).set({ status: 'PAID' }).where(eq(subOrders.orderId, orderId));
    await this.ledger.post(
      {
        description: 'Order paid: money held until delivery and the return window',
        reference: `order:${orderId}`,
        lines: [
          { account: Accounts.pspClearing('OPERATING'), debit: amountPaise },
          { account: Accounts.customerFundsHeld(), credit: amountPaise },
        ],
      },
      tx,
    );
  }

  // ---------- Seller side ----------

  private async storeIdForUser(userId: string) {
    const [row] = await this.db
      .select({ id: storefronts.id })
      .from(storefronts)
      .innerJoin(scholars, eq(scholars.id, storefronts.scholarId))
      .where(eq(scholars.userId, userId));
    if (!row) throw notFound('Storefront');
    return row.id;
  }

  /**
   * The seller's part of each order, with what to pack and where to send it.
   * Customer contact is limited to the name and phone needed for delivery.
   */
  async forSeller(userId: string) {
    const storeId = await this.storeIdForUser(userId);
    const rows = await this.db
      .select({
        sub: subOrders,
        shippingAddress: orders.shippingAddress,
        customerName: users.name,
        customerPhone: users.phone,
      })
      .from(subOrders)
      .innerJoin(orders, eq(orders.id, subOrders.orderId))
      .innerJoin(users, eq(users.id, orders.customerId))
      .where(eq(subOrders.storefrontId, storeId))
      .orderBy(desc(subOrders.createdAt));
    const items = rows.length
      ? await this.db
          .select({ subOrderId: orderItems.subOrderId, title: orderItems.title, quantity: orderItems.quantity, unitPricePaise: orderItems.unitPricePaise })
          .from(orderItems)
          .where(inArray(orderItems.subOrderId, rows.map((r) => r.sub.id)))
      : [];
    return rows.map((r) => ({
      ...r.sub,
      shippingAddress: r.shippingAddress,
      customerName: r.customerName,
      customerPhone: r.customerPhone,
      items: items.filter((i) => i.subOrderId === r.sub.id).map(({ subOrderId: _id, ...i }) => i),
    }));
  }

  private static readonly SELLER_FLOW: Record<string, string[]> = {
    PAID: ['ACCEPTED', 'CANCELLED'],
    ACCEPTED: ['SHIPPED', 'DELIVERED', 'CANCELLED'],
    SHIPPED: ['DELIVERED'],
  };

  async updateSubOrderStatus(userId: string, subOrderId: string, status: 'ACCEPTED' | 'SHIPPED' | 'DELIVERED') {
    const storeId = await this.storeIdForUser(userId);
    const [sub] = await this.db.select().from(subOrders).where(eq(subOrders.id, subOrderId));
    if (!sub) throw notFound('Sub-order');
    if (sub.storefrontId !== storeId) throw forbidden('Not your order');
    if (!OrdersService.SELLER_FLOW[sub.status]?.includes(status)) {
      throw conflict(`Cannot move an order from ${sub.status} to ${status}`);
    }
    const [updated] = await this.db
      .update(subOrders)
      .set({ status })
      .where(eq(subOrders.id, subOrderId))
      .returning();
    return updated;
  }

  /** Job: pay sellers for delivered sub-orders once the return window has closed. */
  async settleDelivered(olderThan: Date) {
    const due = await this.db
      .select()
      .from(subOrders)
      .where(and(eq(subOrders.status, 'DELIVERED'), sql`${subOrders.updatedAt} < ${olderThan}`));
    for (const sub of due) {
      await this.db.transaction(async (tx) => {
        await tx.update(subOrders).set({ status: 'SETTLED' }).where(eq(subOrders.id, sub.id));
        await this.ledger.post(
          {
            description: 'Sub-order settled: seller share and platform commission',
            reference: `sub_order:${sub.id}`,
            lines: [
              { account: Accounts.customerFundsHeld(), debit: sub.grossPaise },
              { account: Accounts.sellerPayable(sub.storefrontId), credit: sub.sellerPaise },
              ...(sub.commissionPaise > 0
                ? [{ account: Accounts.commissionRevenue(), credit: sub.commissionPaise }]
                : []),
            ],
          },
          tx,
        );
      });
    }
    return due.length;
  }
}
