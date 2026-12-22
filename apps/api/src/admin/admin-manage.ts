import { Body, Controller, Delete, Get, HttpCode, Inject, Injectable, Param, ParseUUIDPipe, Patch, Post, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { PRODUCT_CATEGORY_KEYS, SCHOLAR_ROLES, SELLER_PLANS, ClassSchedule, ProductCategory, ScholarRole, SellerPlan } from '@divinifyy/shared';
import { SQL, and, arrayContains, asc, desc, eq, gte, ilike, inArray, isNotNull, lt, ne, or, sql } from 'drizzle-orm';
import type { Response } from 'express';
import { AuthUser, CurrentUser, Roles } from '../common/auth';
import { badRequest, conflict, notFound } from '../common/errors';
import { DB, Database } from '../db/db.module';
import { bookings, listings, orderItems, orders, scholars, storefronts, subOrders, users } from '../db/schema';
import { ListingsService } from '../listings/listings.service';

const PAGE = 50;
const ROLE_NAMES = ['CUSTOMER', 'SCHOLAR', 'ADMIN', 'SHARIAH_BOARD'] as const;
type RoleName = (typeof ROLE_NAMES)[number];
/** Booking states that mean the customer has paid and the money wasn't returned. */
const PAID_BOOKING = ['PAID', 'CONFIRMED', 'EN_ROUTE', 'IN_PROGRESS', 'COMPLETED', 'NO_SHOW', 'DISPUTED'] as const;
const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const like = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

// ---------- Request shapes ----------

class Paging {
  @IsOptional() @Transform(trim) @IsString() @Length(0, 100) q?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) offset = 0;
}
class ListingQuery extends Paging {
  @IsOptional() @IsIn(['PHYSICAL', 'DIGITAL', 'SERVICE', 'CONSULTATION', 'CLASS']) type?: string;
  @IsOptional() @IsIn(['DRAFT', 'PENDING_REVIEW', 'LIVE', 'REJECTED', 'ARCHIVED']) status?: string;
  @IsOptional() @IsString() storefrontId?: string;
}
class ScholarQuery extends Paging {
  @IsOptional() @IsIn(['PENDING', 'IN_REVIEW', 'APPROVED', 'REJECTED', 'SUSPENDED']) status?: string;
}
class UserQuery extends Paging {
  @IsOptional() @IsIn([...ROLE_NAMES, 'BLOCKED']) role?: string;
}
class ReportQuery {
  @Matches(/^\d{4}-\d{2}-\d{2}$/) from: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) to: string;
}

class UpdateListingDto {
  @IsOptional() @Transform(trim) @IsString() @Length(2, 160) title?: string;
  @IsOptional() @IsString() @Length(0, 5000) description?: string;
  @IsOptional() @IsInt() @Min(100) @Max(100_000_000) pricePaise?: number;
  @IsOptional() @IsInt() @Min(0) @Max(1_000_000) stock?: number;
  @IsOptional() @IsIn(PRODUCT_CATEGORY_KEYS) category?: ProductCategory;
  @IsOptional() @IsInt() @Min(5) @Max(600) durationMinutes?: number;
  @IsOptional() @IsObject() classSchedule?: ClassSchedule;
  @IsOptional() @IsIn(['LIVE', 'DRAFT', 'ARCHIVED']) status?: 'LIVE' | 'DRAFT' | 'ARCHIVED';
}
class UpdateScholarDto {
  @IsOptional() @Transform(trim) @IsString() @Length(2, 120) displayName?: string;
  @IsOptional() @Transform(trim) @IsString() @Length(2, 80) city?: string;
  @IsOptional() @IsString() @Length(0, 2000) bio?: string;
  @IsOptional() @IsArray() @ArrayNotEmpty() @IsIn(SCHOLAR_ROLES, { each: true }) roles?: ScholarRole[];
  @IsOptional() @IsArray() @ArrayNotEmpty() @IsString({ each: true }) languages?: string[];
  @IsOptional() @IsBoolean() homeVisitsAllowed?: boolean;
  @IsOptional() @IsBoolean() policeVerified?: boolean;
  @IsOptional() @IsIn(['APPROVED', 'SUSPENDED']) verificationStatus?: 'APPROVED' | 'SUSPENDED';
}
class UpdateStoreDto {
  @IsOptional() @Transform(trim) @IsString() @Length(2, 120) name?: string;
  @IsOptional() @IsString() @Length(0, 200) tagline?: string;
  @IsOptional() @IsString() @Length(0, 5000) about?: string;
  @IsOptional() @IsIn(SELLER_PLANS) plan?: SellerPlan;
}
class RolesDto {
  @IsArray() @IsIn(ROLE_NAMES, { each: true }) roles: RoleName[];
}
class BlockDto {
  @IsBoolean() blocked: boolean;
}

// ---------- Service ----------

@Injectable()
export class AdminManageService {
  constructor(@Inject(DB) private readonly db: Database) {}

  // Products and classes

  async listListings(q: ListingQuery) {
    const where: SQL[] = [];
    if (q.q) where.push(or(ilike(listings.title, like(q.q)), ilike(storefronts.name, like(q.q)))!);
    if (q.type) where.push(sql`${listings.type} = ${q.type}`);
    if (q.status) where.push(sql`${listings.status} = ${q.status}`);
    if (q.storefrontId) where.push(eq(listings.storefrontId, q.storefrontId));
    const cond = where.length ? and(...where) : undefined;
    const rows = await this.db
      .select({ listing: listings, storeName: storefronts.name, storeSlug: storefronts.slug })
      .from(listings)
      .innerJoin(storefronts, eq(storefronts.id, listings.storefrontId))
      .where(cond)
      .orderBy(desc(listings.updatedAt))
      .limit(PAGE)
      .offset(q.offset);
    const [{ total }] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(listings)
      .innerJoin(storefronts, eq(storefronts.id, listings.storefrontId))
      .where(cond);
    return { total, rows: rows.map((r) => ({ ...r.listing, storeName: r.storeName, storeSlug: r.storeSlug })) };
  }

  /** Admin edits go live as they are: no second review. */
  async updateListing(id: string, input: UpdateListingDto) {
    const [existing] = await this.db.select().from(listings).where(eq(listings.id, id));
    if (!existing) throw notFound('Product');
    const { status, ...fields } = input;
    ListingsService.validate({
      ...fields,
      type: existing.type,
      stock: fields.stock ?? existing.stock ?? undefined,
      ...(existing.type === 'CLASS' ? { classSchedule: fields.classSchedule ?? existing.classSchedule ?? undefined } : {}),
    });
    if (fields.stock !== undefined && !['PHYSICAL', 'CLASS'].includes(existing.type)) {
      throw badRequest('Only products and classes have a stock or seat count');
    }
    const [l] = await this.db
      .update(listings)
      .set({ ...fields, ...(status ? { status } : {}), updatedAt: new Date() })
      .where(eq(listings.id, id))
      .returning();
    return l;
  }

  /**
   * Deletes a product nobody has ordered or booked. One with orders or bookings
   * is archived instead, so order history stays complete.
   */
  async removeListing(id: string) {
    const [existing] = await this.db.select({ id: listings.id }).from(listings).where(eq(listings.id, id));
    if (!existing) throw notFound('Product');
    const n = sql<number>`count(*)::int`;
    const [ordered] = await this.db.select({ n }).from(orderItems).where(eq(orderItems.listingId, id));
    const [booked] = await this.db.select({ n }).from(bookings).where(eq(bookings.listingId, id));
    if (ordered.n + booked.n > 0) {
      await this.db.update(listings).set({ status: 'ARCHIVED', updatedAt: new Date() }).where(eq(listings.id, id));
      return { id, result: 'ARCHIVED' as const };
    }
    await this.db.delete(listings).where(eq(listings.id, id));
    return { id, result: 'DELETED' as const };
  }

  // Scholars and stores

  async listScholars(q: ScholarQuery) {
    const where: SQL[] = [];
    if (q.q) where.push(or(ilike(scholars.displayName, like(q.q)), ilike(scholars.city, like(q.q)), ilike(users.email, like(q.q)), ilike(users.phone, like(q.q)))!);
    if (q.status) where.push(sql`${scholars.verificationStatus} = ${q.status}`);
    const cond = where.length ? and(...where) : undefined;
    const rows = await this.db
      .select({
        scholar: scholars,
        email: users.email,
        phone: users.phone,
        store: { id: storefronts.id, name: storefronts.name, slug: storefronts.slug, tagline: storefronts.tagline, about: storefronts.about, plan: storefronts.plan },
      })
      .from(scholars)
      .innerJoin(users, eq(users.id, scholars.userId))
      .leftJoin(storefronts, eq(storefronts.scholarId, scholars.id))
      .where(cond)
      .orderBy(asc(scholars.displayName))
      .limit(PAGE)
      .offset(q.offset);
    const [{ total }] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(scholars)
      .innerJoin(users, eq(users.id, scholars.userId))
      .where(cond);
    return {
      total,
      rows: rows.map((r) => ({ ...r.scholar, email: r.email, phone: r.phone, store: r.store?.id ? r.store : null })),
    };
  }

  async updateScholar(id: string, input: UpdateScholarDto) {
    const [existing] = await this.db.select().from(scholars).where(eq(scholars.id, id));
    if (!existing) throw notFound('Scholar');
    const approving = input.verificationStatus === 'APPROVED' && existing.verificationStatus !== 'APPROVED';
    const [s] = await this.db
      .update(scholars)
      .set({ ...input, ...(approving ? { verifiedAt: new Date() } : {}), updatedAt: new Date() })
      .where(eq(scholars.id, id))
      .returning();
    return s;
  }

  async updateStore(id: string, input: UpdateStoreDto) {
    const [s] = await this.db.update(storefronts).set({ ...input, updatedAt: new Date() }).where(eq(storefronts.id, id)).returning();
    if (!s) throw notFound('Store');
    return s;
  }

  // Users and admins

  async listUsers(q: UserQuery) {
    const where: SQL[] = [];
    if (q.q) where.push(or(ilike(users.email, like(q.q)), ilike(users.phone, like(q.q)), ilike(users.name, like(q.q)))!);
    if (q.role === 'BLOCKED') where.push(isNotNull(users.blockedAt));
    else if (q.role) where.push(arrayContains(users.roles, [q.role as RoleName]));
    const cond = where.length ? and(...where) : undefined;
    const rows = await this.db
      .select({ id: users.id, email: users.email, phone: users.phone, name: users.name, roles: users.roles, blockedAt: users.blockedAt, createdAt: users.createdAt })
      .from(users)
      .where(cond)
      .orderBy(desc(users.createdAt))
      .limit(PAGE)
      .offset(q.offset);
    const [{ total }] = await this.db.select({ total: sql<number>`count(*)::int` }).from(users).where(cond);
    return { total, rows };
  }

  private async otherAdmins(id: string) {
    const [{ n }] = await this.db
      .select({ n: sql<number>`count(*)::int` })
      .from(users)
      .where(and(arrayContains(users.roles, ['ADMIN']), ne(users.id, id), sql`${users.blockedAt} IS NULL`));
    return n;
  }

  async setRoles(id: string, roles: RoleName[], adminId: string) {
    const [u] = await this.db.select().from(users).where(eq(users.id, id));
    if (!u) throw notFound('User');
    const next = Array.from(new Set<RoleName>(['CUSTOMER', ...roles]));
    const losingAdmin = u.roles.includes('ADMIN') && !next.includes('ADMIN');
    if (losingAdmin && id === adminId) throw badRequest("You can't remove your own admin access. Ask another admin.");
    if (losingAdmin && (await this.otherAdmins(id)) === 0) throw badRequest("This is the last admin, so admin access can't be removed.");
    if (next.includes('SCHOLAR') && !u.roles.includes('SCHOLAR')) {
      const [profile] = await this.db.select({ id: scholars.id }).from(scholars).where(eq(scholars.userId, id));
      if (!profile) throw badRequest('Add them as a hafiz or scholar first (Hafiz & scholars), then they get the scholar role.');
    }
    const [updated] = await this.db.update(users).set({ roles: next, updatedAt: new Date() }).where(eq(users.id, id)).returning();
    return { id: updated.id, roles: updated.roles };
  }

  async setBlocked(id: string, blocked: boolean, adminId: string) {
    if (id === adminId) throw badRequest("You can't block your own account.");
    const [u] = await this.db.select().from(users).where(eq(users.id, id));
    if (!u) throw notFound('User');
    if (blocked && u.roles.includes('ADMIN') && (await this.otherAdmins(id)) === 0) {
      throw badRequest("This is the last admin, so the account can't be blocked.");
    }
    const [updated] = await this.db
      .update(users)
      .set({ blockedAt: blocked ? new Date() : null, updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning();
    return { id: updated.id, blockedAt: updated.blockedAt };
  }

  // Sales and reports (dates are India time)

  private range(q: ReportQuery) {
    const from = new Date(`${q.from}T00:00:00+05:30`);
    const to = new Date(new Date(`${q.to}T00:00:00+05:30`).getTime() + 86_400_000);
    if (!(from < to)) throw badRequest('The start date must be on or before the end date');
    if (to.getTime() - from.getTime() > 400 * 86_400_000) throw badRequest('Pick a range of about a year or less');
    return { from, to };
  }

  async report(q: ReportQuery) {
    const { from, to } = this.range(q);
    const day = (col: unknown) => sql<string>`to_char((${col}) AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD')`;
    const inRange = (col: Parameters<typeof gte>[0]) => and(gte(col, from), lt(col, to));

    const orderDays = await this.db
      .select({ day: day(orders.createdAt), n: sql<number>`count(*)::int`, paise: sql<number>`coalesce(sum(${orders.totalPaise}),0)::bigint` })
      .from(orders)
      .where(and(inRange(orders.createdAt), eq(orders.status, 'PAID')))
      .groupBy(sql`1`);
    const bookingDays = await this.db
      .select({ day: day(bookings.createdAt), n: sql<number>`count(*)::int`, paise: sql<number>`coalesce(sum(${bookings.amountPaise}),0)::bigint` })
      .from(bookings)
      .where(and(inRange(bookings.createdAt), inArray(bookings.status, [...PAID_BOOKING])))
      .groupBy(sql`1`);
    const [refunds] = await this.db
      .select({ n: sql<number>`count(*)::int`, paise: sql<number>`coalesce(sum(${orders.totalPaise}),0)::bigint` })
      .from(orders)
      .where(and(inRange(orders.createdAt), eq(orders.status, 'REFUNDED')));
    const [newUsers] = await this.db.select({ n: sql<number>`count(*)::int` }).from(users).where(inRange(users.createdAt));
    const top = await this.db
      .select({
        title: orderItems.title,
        units: sql<number>`sum(${orderItems.quantity})::int`,
        paise: sql<number>`sum(${orderItems.quantity} * ${orderItems.unitPricePaise})::bigint`,
      })
      .from(orderItems)
      .innerJoin(subOrders, eq(subOrders.id, orderItems.subOrderId))
      .innerJoin(orders, eq(orders.id, subOrders.orderId))
      .where(and(inRange(orders.createdAt), eq(orders.status, 'PAID')))
      .groupBy(orderItems.title)
      .orderBy(desc(sql`3`))
      .limit(10);

    // One row per day in the range, zeros included, so the chart has no gaps.
    const days: { day: string; orders: number; ordersPaise: number; bookings: number; bookingsPaise: number }[] = [];
    for (let t = from.getTime(); t < to.getTime(); t += 86_400_000) {
      const d = new Date(t + 5.5 * 3_600_000).toISOString().slice(0, 10);
      const o = orderDays.find((r) => r.day === d);
      const b = bookingDays.find((r) => r.day === d);
      days.push({ day: d, orders: o?.n ?? 0, ordersPaise: Number(o?.paise ?? 0), bookings: b?.n ?? 0, bookingsPaise: Number(b?.paise ?? 0) });
    }
    const sum = (k: 'orders' | 'ordersPaise' | 'bookings' | 'bookingsPaise') => days.reduce((s, d) => s + d[k], 0);
    return {
      from: q.from,
      to: q.to,
      totals: {
        revenuePaise: sum('ordersPaise') + sum('bookingsPaise'),
        orders: sum('orders'),
        ordersPaise: sum('ordersPaise'),
        bookings: sum('bookings'),
        bookingsPaise: sum('bookingsPaise'),
        refunds: refunds.n,
        refundsPaise: Number(refunds.paise),
        newUsers: newUsers.n,
      },
      days,
      topProducts: top.map((t) => ({ title: t.title, units: t.units, paise: Number(t.paise) })),
    };
  }

  /** Orders in the range as CSV, for a spreadsheet. */
  async ordersCsv(q: ReportQuery) {
    const { from, to } = this.range(q);
    const rows = await this.db
      .select({ order: orders, email: users.email, phone: users.phone, name: users.name })
      .from(orders)
      .innerJoin(users, eq(users.id, orders.customerId))
      .where(and(gte(orders.createdAt, from), lt(orders.createdAt, to)))
      .orderBy(asc(orders.createdAt))
      .limit(20_000);
    const items = rows.length
      ? await this.db
          .select({ orderId: subOrders.orderId, title: orderItems.title, quantity: orderItems.quantity })
          .from(orderItems)
          .innerJoin(subOrders, eq(subOrders.id, orderItems.subOrderId))
          .where(inArray(subOrders.orderId, rows.map((r) => r.order.id)))
      : [];
    // Quote every cell; a leading = + - @ is neutralised so spreadsheets don't run it as a formula.
    const cell = (v: unknown) => {
      let s = v === null || v === undefined ? '' : String(v);
      if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
      return `"${s.replace(/"/g, '""')}"`;
    };
    const head = ['Date (IST)', 'Order', 'Status', 'Total (₹)', 'Customer', 'Email', 'Phone', 'Items', 'Ship to'];
    const lines = rows.map(({ order: o, email, phone, name }) =>
      [
        new Date(o.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
        o.id,
        o.status,
        (o.totalPaise / 100).toFixed(2),
        name ?? '',
        email ?? '',
        phone ?? '',
        items.filter((i) => i.orderId === o.id).map((i) => `${i.quantity} x ${i.title}`).join('; '),
        o.shippingAddress ?? '',
      ].map(cell).join(','),
    );
    return '\uFEFF' + [head.map(cell).join(','), ...lines].join('\r\n') + '\r\n';
  }
}

// ---------- Routes (admins only) ----------

@ApiTags('admin')
@ApiBearerAuth()
@Roles('ADMIN')
@Controller('admin/manage')
export class AdminManageController {
  constructor(private readonly manage: AdminManageService) {}

  @Get('listings') listings(@Query() q: ListingQuery) { return this.manage.listListings(q); }
  @Patch('listings/:id') updateListing(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateListingDto) { return this.manage.updateListing(id, dto); }
  @Delete('listings/:id') removeListing(@Param('id', ParseUUIDPipe) id: string) { return this.manage.removeListing(id); }

  @Get('scholars') scholars(@Query() q: ScholarQuery) { return this.manage.listScholars(q); }
  @Patch('scholars/:id') updateScholar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateScholarDto) { return this.manage.updateScholar(id, dto); }
  @Patch('storefronts/:id') updateStore(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateStoreDto) { return this.manage.updateStore(id, dto); }

  @Get('users') users(@Query() q: UserQuery) { return this.manage.listUsers(q); }
  @Post('users/:id/roles') @HttpCode(200)
  setRoles(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RolesDto) { return this.manage.setRoles(id, dto.roles, me.id); }
  @Post('users/:id/block') @HttpCode(200)
  setBlocked(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: BlockDto) { return this.manage.setBlocked(id, dto.blocked, me.id); }

  @Get('reports') report(@Query() q: ReportQuery) { return this.manage.report(q); }
  @Get('reports/orders.csv')
  async ordersCsv(@Query() q: ReportQuery, @Res() res: Response) {
    const csv = await this.manage.ordersCsv(q);
    res.setHeader('content-type', 'text/csv; charset=utf-8');
    res.setHeader('content-disposition', `attachment; filename="divinifyy-orders-${q.from}-to-${q.to}.csv"`);
    res.send(csv);
  }
}
