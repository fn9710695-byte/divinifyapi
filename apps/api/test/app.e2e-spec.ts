/**
 * End-to-end tests against a real PostgreSQL database: they exercise the
 * HTTP API, the migrations and the database-level ledger rules together.
 */
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createHmac } from 'crypto';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { createApp } from '../src/bootstrap';
import { applyMigrations } from '../src/db/auto-setup';
import { users } from '../src/db/schema';

const url = process.env.DATABASE_URL!;
let app: INestApplication;
let pool: Pool;

async function login(phone: string): Promise<string> {
  const r1 = await request(app.getHttpServer()).post('/auth/otp/request').send({ phone }).expect(200);
  const r2 = await request(app.getHttpServer())
    .post('/auth/otp/verify')
    .send({ phone, code: r1.body.devCode })
    .expect(200);
  return r2.body.accessToken;
}

async function grantRole(phone: string, role: 'ADMIN' | 'SHARIAH_BOARD') {
  const db = drizzle(pool);
  await db.execute(sql`UPDATE users SET roles = roles || ARRAY[${role}]::user_role[] WHERE phone = ${phone}`);
}

const api = () => request(app.getHttpServer());
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

function signedWebhook(event: object) {
  const body = JSON.stringify(event);
  const sig = createHmac('sha256', 'whsec_test').update(body).digest('hex');
  return { body, sig };
}

beforeAll(async () => {
  pool = new Pool({ connectionString: url });
  await pool.query('DROP SCHEMA IF EXISTS public CASCADE; DROP SCHEMA IF EXISTS drizzle CASCADE; CREATE SCHEMA public;');
  // The same embedded migrations the API applies on start-up.
  expect(await applyMigrations(url)).toHaveLength(7);
  expect(await applyMigrations(url)).toHaveLength(0);

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = moduleRef.createNestApplication({ rawBody: true });
  createApp(app);
  await app.init();
});

afterAll(async () => {
  await app?.close();
  await pool?.end();
});

describe('Divinifyy API', () => {
  let customer: string;
  let scholarUser: string;
  let admin: string;
  let board: string;
  let scholarId: string;
  let serviceListingId: string;
  let productListingId: string;
  let bookingId: string;
  let causeId: string;

  it('is healthy', async () => {
    await api().get('/health').expect(200, { status: 'ok', db: 'ok' });
  });

  it('logs people in with OTP and rejects a wrong code', async () => {
    const r = await api().post('/auth/otp/request').send({ phone: '+919800000099' }).expect(200);
    const wrong = r.body.devCode === '000000' ? '111111' : '000000';
    await api().post('/auth/otp/verify').send({ phone: '+919800000099', code: wrong }).expect(401);

    customer = await login('+919800000001');
    scholarUser = await login('+919800000002');
    await login('+919800000003');
    await login('+919800000004');
    await grantRole('+919800000003', 'ADMIN');
    await grantRole('+919800000004', 'SHARIAH_BOARD');
    admin = await login('+919800000003'); // fresh token carries the new role
    board = await login('+919800000004');
    await api().get('/me').set(auth(customer)).expect(200);
    await api().get('/me').expect(401);
  });

  it('signs in by email code, case-insensitively, and rejects a wrong code', async () => {
    const r = await api().post('/auth/email/request').send({ email: 'Aisha@Example.com ' }).expect(200);
    expect(r.body.devCode).toMatch(/^\d{6}$/);
    const wrong = r.body.devCode === '000000' ? '111111' : '000000';
    await api().post('/auth/email/verify').send({ email: 'aisha@example.com', code: wrong }).expect(401);
    const ok = await api()
      .post('/auth/email/verify')
      .send({ email: 'aisha@example.com', code: r.body.devCode })
      .expect(200);
    expect(ok.body.user.email).toBe('aisha@example.com');
    expect(ok.body.user.phone).toBeNull();
    // A second sign-in reaches the same account.
    const again = await api().post('/auth/email/request').send({ email: 'aisha@example.com' }).expect(200);
    const second = await api()
      .post('/auth/email/verify')
      .send({ email: 'aisha@example.com', code: again.body.devCode })
      .expect(200);
    expect(second.body.user.id).toBe(ok.body.user.id);
    await api().post('/auth/email/request').send({ email: 'not-an-email' }).expect(400);
  });

  it('makes listed emails admins when they sign in', async () => {
    const c = (await api().post('/auth/email/request').send({ email: 'Owner@Divinifyy.test' }).expect(200)).body.devCode;
    const r = await api().post('/auth/email/verify').send({ email: 'owner@divinifyy.test', code: c }).expect(200);
    expect(r.body.user.roles).toContain('ADMIN');
    await api().get('/admin/scholars').set(auth(r.body.accessToken)).expect(200);
  });

  it('onboards a scholar through verification', async () => {
    const r = await api()
      .post('/scholars/apply')
      .set(auth(scholarUser))
      .send({
        displayName: 'Mufti Ahmed',
        faith: 'ISLAM',
        school: 'HANAFI',
        roles: ['MUFTI', 'IMAM'],
        gender: 'MALE',
        languages: ['ur', 'en'],
        city: 'Hyderabad',
        homeVisitsAllowed: true,
      })
      .expect(201);
    scholarId = r.body.id;

    // Not visible in search until approved; cannot open a store yet.
    expect((await api().get('/scholars?faith=ISLAM').expect(200)).body).toHaveLength(0);
    await api()
      .post('/storefronts')
      .set(auth(scholarUser))
      .send({ slug: 'mufti-ahmed', name: 'Mufti Ahmed' })
      .expect(404);

    await api().post(`/admin/scholars/${scholarId}/decision`).set(auth(customer)).send({ decision: 'APPROVE' }).expect(403);
    await api()
      .post(`/admin/scholars/${scholarId}/decision`)
      .set(auth(admin))
      .send({ decision: 'APPROVE', policeVerified: true })
      .expect(200);

    const found = await api().get('/scholars?faith=ISLAM&school=HANAFI&city=hyderabad&language=ur').expect(200);
    expect(found.body).toHaveLength(1);
    expect(found.body[0]).not.toHaveProperty('userId');
  });

  it('opens a storefront with listings that go live only after review', async () => {
    await api()
      .post('/storefronts')
      .set(auth(scholarUser))
      .send({ slug: 'mufti-ahmed', name: 'Mufti Ahmed', tagline: 'Nikah and Quran khwani' })
      .expect(201);
    await api().post('/storefronts').set(auth(customer)).send({ slug: 'other-store', name: 'Other store' }).expect(404);

    const svc = await api()
      .post('/listings')
      .set(auth(scholarUser))
      .send({ type: 'SERVICE', title: 'Quran khwani at home', pricePaise: 250_000, durationMinutes: 120 })
      .expect(201);
    serviceListingId = svc.body.id;
    expect(svc.body.status).toBe('PENDING_REVIEW');

    const prod = await api()
      .post('/listings')
      .set(auth(scholarUser))
      .send({ type: 'PHYSICAL', title: 'Ramadan hamper', pricePaise: 150_000, stock: 2 })
      .expect(201);
    productListingId = prod.body.id;

    expect((await api().get('/storefronts/mufti-ahmed').expect(200)).body.listings).toHaveLength(0);

    for (const id of [serviceListingId, productListingId]) {
      await api().post(`/admin/listings/${id}/review`).set(auth(admin)).send({ approve: true }).expect(200);
    }
    const store = await api().get('/storefronts/mufti-ahmed').expect(200);
    expect(store.body.listings).toHaveLength(2);
    expect(store.body.scholar.verified).toBe(true);

    await api().post('/storefronts/mufti-ahmed/follow').set(auth(customer)).expect(200);
    expect((await api().get('/storefronts/mufti-ahmed').expect(200)).body.followers).toBe(1);
  });

  it('runs a booking from payment to settlement, with the ledger balancing', async () => {
    const startsAt = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString();
    const b = await api()
      .post('/bookings')
      .set(auth(customer))
      .send({ listingId: serviceListingId, startsAt, address: '12 Road No. 3, Banjara Hills, Hyderabad' })
      .expect(201);
    bookingId = b.body.id;
    expect(b.body.status).toBe('AWAITING_PAYMENT');
    expect(b.body.commissionBps).toBe(2000);

    // The same slot can't be taken twice.
    await api().post('/bookings').set(auth(customer)).send({ listingId: serviceListingId, startsAt }).expect(409);

    const checkout = await api()
      .post('/payments/checkout')
      .set(auth(customer))
      .send({ purpose: 'BOOKING', referenceId: bookingId })
      .expect(201);
    expect(checkout.body.amountPaise).toBe(250_000);

    // A webhook with a bad signature is rejected.
    await api()
      .post('/payments/webhooks/razorpay')
      .set('x-razorpay-signature', 'bad')
      .set('content-type', 'application/json')
      .send(JSON.stringify({ event: 'payment.captured' }))
      .expect(401);

    const event = {
      event: 'payment.captured',
      payload: { payment: { entity: { id: 'pay_test_1', order_id: checkout.body.providerOrderId, amount: 250_000 } } },
    };
    const { body, sig } = signedWebhook(event);
    const send = () =>
      api()
        .post('/payments/webhooks/razorpay')
        .set('x-razorpay-signature', sig)
        .set('x-razorpay-event-id', 'evt_1')
        .set('content-type', 'application/json')
        .send(body)
        .expect(200);
    await send();
    expect((await send()).body.duplicate).toBe(true); // retried webhook applied once

    // Scholar sees the booking without the codes; customer sees the codes.
    const asScholar = await api().get(`/bookings/${bookingId}`).set(auth(scholarUser)).expect(200);
    expect(asScholar.body.status).toBe('PAID');
    expect(asScholar.body.startCode).toBeUndefined();
    const asCustomer = await api().get(`/bookings/${bookingId}`).set(auth(customer)).expect(200);
    const { startCode, endCode } = asCustomer.body;

    const act = (t: string, action: string, code?: string) =>
      api().post(`/bookings/${bookingId}/actions`).set(auth(t)).send({ action, code });

    await act(customer, 'SCHOLAR_ACCEPT').expect(403);
    await act(scholarUser, 'SCHOLAR_ACCEPT').expect(200);
    await act(scholarUser, 'SCHOLAR_EN_ROUTE').expect(200);
    await act(scholarUser, 'START', startCode === '0000' ? '1111' : '0000').expect(400);
    await act(scholarUser, 'START', startCode).expect(200);
    await act(scholarUser, 'COMPLETE', endCode).expect(200);
    await act(scholarUser, 'COMPLETE', endCode).expect(409);

    // Pretend the dispute window has passed, then run the jobs.
    await pool.query(`UPDATE bookings SET updated_at = now() - interval '3 days' WHERE id = $1`, [bookingId]);
    await api().post('/jobs/run').set('authorization', 'Bearer wrong').expect(401);
    const jobs = await api().post('/jobs/run').set('authorization', 'Bearer jobs_test_secret').expect(200);
    expect(jobs.body.settledBookings).toBe(1);

    const balances = await pool.query(`
      SELECT a.code, SUM(l.debit_paise) AS d, SUM(l.credit_paise) AS c
        FROM journal_lines l JOIN ledger_accounts a ON a.id = l.account_id
       GROUP BY a.code`);
    const byCode = Object.fromEntries(balances.rows.map((r) => [r.code, Number(r.c) - Number(r.d)]));
    expect(byCode['OPERATING:CUSTOMER_FUNDS_HELD']).toBe(0);
    expect(byCode[`OPERATING:SCHOLAR_PAYABLE:${scholarId}`]).toBe(200_000);
    expect(byCode['OPERATING:COMMISSION_REVENUE']).toBe(50_000);

    const events = await pool.query(`SELECT to_status FROM booking_events WHERE booking_id = $1 ORDER BY created_at`, [bookingId]);
    expect(events.rows.map((r) => r.to_status)).toEqual([
      'PAID',
      'CONFIRMED',
      'EN_ROUTE',
      'IN_PROGRESS',
      'COMPLETED',
      'SETTLED',
    ]);
  });

  it('refunds a cancelled paid booking in full', async () => {
    const startsAt = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString();
    const b = await api().post('/bookings').set(auth(customer)).send({ listingId: serviceListingId, startsAt }).expect(201);
    const co = await api().post('/payments/checkout').set(auth(customer)).send({ purpose: 'BOOKING', referenceId: b.body.id }).expect(201);
    await api().post('/payments/dev/capture').set(auth(customer)).send({ providerOrderId: co.body.providerOrderId }).expect(200);

    const r = await api().post(`/bookings/${b.body.id}/actions`).set(auth(customer)).send({ action: 'CUSTOMER_CANCEL' }).expect(200);
    expect(r.body.status).toBe('REFUNDED');
    const held = await pool.query(`
      SELECT SUM(l.credit_paise) - SUM(l.debit_paise) AS bal FROM journal_lines l
      JOIN ledger_accounts a ON a.id = l.account_id WHERE a.code = 'OPERATING:CUSTOMER_FUNDS_HELD'`);
    expect(Number(held.rows[0].bal)).toBe(0);
  });

  it('splits a cart by seller and reserves stock', async () => {
    await api()
      .post('/orders')
      .set(auth(customer))
      .send({ items: [{ listingId: productListingId, quantity: 3 }], shippingAddress: 'Somewhere in Hyderabad' })
      .expect(409); // only 2 in stock

    await api()
      .post('/orders')
      .set(auth(customer))
      .send({ items: [{ listingId: serviceListingId, quantity: 1 }] })
      .expect(400); // services are booked, not bought

    const o = await api()
      .post('/orders')
      .set(auth(customer))
      .send({ items: [{ listingId: productListingId, quantity: 2 }], shippingAddress: 'Somewhere in Hyderabad' })
      .expect(201);
    expect(o.body.totalPaise).toBe(300_000);
    expect(o.body.subOrders).toHaveLength(1);
    expect(o.body.subOrders[0].commissionPaise).toBe(45_000); // 15% Basic plan on products

    const co = await api().post('/payments/checkout').set(auth(customer)).send({ purpose: 'ORDER', referenceId: o.body.id }).expect(201);
    await api().post('/payments/dev/capture').set(auth(customer)).send({ providerOrderId: co.body.providerOrderId }).expect(200);

    const seller = await api().get('/orders/seller').set(auth(scholarUser)).expect(200);
    expect(seller.body[0].status).toBe('PAID');
    await api().post(`/orders/sub/${seller.body[0].id}/status`).set(auth(scholarUser)).send({ status: 'SHIPPED' }).expect(409);
    await api().post(`/orders/sub/${seller.body[0].id}/status`).set(auth(scholarUser)).send({ status: 'ACCEPTED' }).expect(200);

    const listing = await api().get(`/listings/${productListingId}`).expect(200);
    expect(listing.body.stock).toBe(0);
  });

  it('lets an admin approve, cancel and refund orders and confirm bookings', async () => {
    const summary = await api().get('/admin/summary').set(auth(admin)).expect(200);
    expect(summary.body).toHaveProperty('ordersToApprove');
    await api().get('/admin/orders').set(auth(customer)).expect(403);

    // The order from the previous test is paid and accepted: refund it, stock comes back.
    const list = await api().get('/admin/orders').set(auth(admin)).expect(200);
    const paid = list.body.find((o: { status: string }) => o.status === 'PAID');
    expect(paid.subOrders[0].items[0].title).toBeTruthy();
    await api().post(`/admin/orders/${paid.id}/cancel`).set(auth(admin)).expect(409); // paid: refund instead
    const r = await api().post(`/admin/orders/${paid.id}/refund`).set(auth(admin)).send({ note: 'Out of stock' }).expect(200);
    expect(r.body.status).toBe('REFUNDED');
    await api().post(`/admin/orders/${paid.id}/refund`).set(auth(admin)).expect(409);
    expect((await api().get(`/listings/${productListingId}`).expect(200)).body.stock).toBe(2);

    // A new paid order is approved by the admin.
    const o = await api()
      .post('/orders')
      .set(auth(customer))
      .send({ items: [{ listingId: productListingId, quantity: 1 }], shippingAddress: 'Somewhere in Hyderabad' })
      .expect(201);
    const co = await api().post('/payments/checkout').set(auth(customer)).send({ purpose: 'ORDER', referenceId: o.body.id }).expect(201);
    await api().post('/payments/dev/capture').set(auth(customer)).send({ providerOrderId: co.body.providerOrderId }).expect(200);
    expect((await api().post(`/admin/orders/${o.body.id}/approve`).set(auth(admin)).expect(200)).body.approved).toBe(1);
    await api().post(`/admin/sub-orders/${o.body.subOrders[0].id}/status`).set(auth(admin)).send({ status: 'SHIPPED' }).expect(200);

    // An unpaid order is cancelled and its stock released.
    const unpaid = await api()
      .post('/orders')
      .set(auth(customer))
      .send({ items: [{ listingId: productListingId, quantity: 1 }], shippingAddress: 'Somewhere in Hyderabad' })
      .expect(201);
    expect((await api().get(`/listings/${productListingId}`).expect(200)).body.stock).toBe(0);
    await api().post(`/admin/orders/${unpaid.body.id}/cancel`).set(auth(admin)).expect(200);
    expect((await api().get(`/listings/${productListingId}`).expect(200)).body.stock).toBe(1);

    // A paid booking is confirmed by the admin.
    const startsAt = new Date(Date.now() + 9 * 24 * 60 * 60 * 1000).toISOString();
    const b = await api().post('/bookings').set(auth(customer)).send({ listingId: serviceListingId, startsAt }).expect(201);
    const bc = await api().post('/payments/checkout').set(auth(customer)).send({ purpose: 'BOOKING', referenceId: b.body.id }).expect(201);
    await api().post('/payments/dev/capture').set(auth(customer)).send({ providerOrderId: bc.body.providerOrderId }).expect(200);
    const bookingsList = await api().get('/admin/bookings').set(auth(admin)).expect(200);
    expect(bookingsList.body.find((x: { id: string }) => x.id === b.body.id).status).toBe('PAID');
    const ok = await api().post(`/admin/bookings/${b.body.id}/approve`).set(auth(admin)).expect(200);
    expect(ok.body.status).toBe('CONFIRMED');
  });

  it('handles admin access requests', async () => {
    const asker = await login('+919800000060');
    expect((await api().get('/admin-access/me').set(auth(asker)).expect(200)).body).toEqual({ isAdmin: false, request: null, adminListSet: true });
    const req = await api().post('/admin-access/request').set(auth(asker)).send({ note: 'Masjid committee' }).expect(200);
    const again = await api().post('/admin-access/request').set(auth(asker)).send({}).expect(200);
    expect(again.body.id).toBe(req.body.id); // one open request at a time
    await api().get('/admin/access-requests').set(auth(asker)).expect(403);

    const queue = await api().get('/admin/access-requests').set(auth(admin)).expect(200);
    expect(queue.body.map((x: { id: string }) => x.id)).toContain(req.body.id);
    await api().post(`/admin/access-requests/${req.body.id}/decision`).set(auth(admin)).send({ approve: true }).expect(200);
    await api().post(`/admin/access-requests/${req.body.id}/decision`).set(auth(admin)).send({ approve: false }).expect(409);

    const fresh = await login('+919800000060');
    await api().get('/admin/summary').set(auth(fresh)).expect(200);
    expect((await api().get('/admin-access/me').set(auth(fresh)).expect(200)).body.isAdmin).toBe(true);
    await api().post('/admin-access/request').set(auth(fresh)).send({}).expect(409);
  });

  it('lets an admin manage products, scholars, users and see reports', async () => {
    await api().get('/admin/manage/listings').set(auth(customer)).expect(403);
    const list = await api().get('/admin/manage/listings?q=a').set(auth(admin)).expect(200);
    expect(list.body.total).toBeGreaterThan(0);
    const product = (await api().get('/admin/manage/listings?type=PHYSICAL').set(auth(admin)).expect(200)).body.rows[0];
    const edited = await api().patch(`/admin/manage/listings/${product.id}`).set(auth(admin)).send({ pricePaise: 12345, stock: 9 }).expect(200);
    expect(edited.body).toMatchObject({ pricePaise: 12345, stock: 9, status: product.status });
    await api().patch(`/admin/manage/listings/${product.id}`).set(auth(admin)).send({ pricePaise: -5 }).expect(400);
    await api().patch(`/admin/manage/listings/${product.id}`).set(auth(admin)).send({ status: 'ARCHIVED' }).expect(200);
    // An ordered product is archived, not deleted.
    expect((await api().delete(`/admin/manage/listings/${productListingId}`).set(auth(admin)).expect(200)).body.result).toBe('ARCHIVED');

    const scholarsList = await api().get('/admin/manage/scholars').set(auth(admin)).expect(200);
    const sch = scholarsList.body.rows[0];
    await api().patch(`/admin/manage/scholars/${sch.id}`).set(auth(admin)).send({ city: 'Mysuru', verificationStatus: 'SUSPENDED' }).expect(200);
    if (sch.store) await api().patch(`/admin/manage/storefronts/${sch.store.id}`).set(auth(admin)).send({ tagline: 'Updated by admin' }).expect(200);

    // Users: roles and blocking take effect at once, and the last admin is protected.
    const target = await login('+919800000071');
    const me = (await api().get('/me').set(auth(target)).expect(200)).body;
    const adminUser = (await api().get('/me').set(auth(admin)).expect(200)).body;
    await api().post(`/admin/manage/users/${adminUser.id}/block`).set(auth(admin)).send({ blocked: true }).expect(400);
    await api().post(`/admin/manage/users/${me.id}/roles`).set(auth(admin)).send({ roles: ['ADMIN'] }).expect(200);
    await api().get('/admin/summary').set(auth(target)).expect(200); // same token, new role
    await api().post(`/admin/manage/users/${me.id}/roles`).set(auth(admin)).send({ roles: [] }).expect(200);
    await api().get('/admin/summary').set(auth(target)).expect(403);
    await api().post(`/admin/manage/users/${me.id}/block`).set(auth(admin)).send({ blocked: true }).expect(200);
    await api().get('/me').set(auth(target)).expect(403);
    const code = (await api().post('/auth/otp/request').send({ phone: '+919800000071' }).expect(200)).body.devCode;
    await api().post('/auth/otp/verify').send({ phone: '+919800000071', code }).expect(403);
    await api().post(`/admin/manage/users/${me.id}/block`).set(auth(admin)).send({ blocked: false }).expect(200);
    await api().get('/me').set(auth(target)).expect(200);
    const found = await api().get('/admin/manage/users?q=9800000071').set(auth(admin)).expect(200);
    expect(found.body.rows[0].id).toBe(me.id);

    const today = new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
    const rep = await api().get(`/admin/manage/reports?from=2026-01-01&to=${today}`).set(auth(admin)).expect(200);
    expect(rep.body.totals.orders).toBeGreaterThan(0);
    expect(rep.body.days.at(-1).day).toBe(today);
    const csv = await api().get(`/admin/manage/reports/orders.csv?from=2026-01-01&to=${today}`).set(auth(admin)).expect(200);
    expect(csv.headers['content-type']).toMatch(/text\/csv/);
    expect(csv.text).toContain('Total (₹)');
    await api().get(`/admin/manage/reports?from=${today}&to=2026-01-01`).set(auth(admin)).expect(400);
  });

  it('calculates Zakat and keeps Zakat money in its own fund', async () => {
    const calc = await api()
      .post('/giving/zakat/calculate')
      .send({ assets: { cash: 20_000_000, goldGrams: 20 }, liabilities: { debtsDueNow: 0 }, nisabBasis: 'SILVER' })
      .expect(200);
    // 2,00,000 + 20g x 7,600 = 3,52,000 rupees; 2.5% = 8,800 rupees
    expect(calc.body.zakatDue).toBe(880_000);
    expect(calc.body.meetsNisab).toBe(true);

    await api().post('/admin/causes').set(auth(admin)).send({ name: 'X', allowedFunds: ['ZAKAT'] }).expect(403);
    const cause = await api()
      .post('/admin/causes')
      .set(auth(board))
      .send({ name: 'Hyderabad food bank', allowedFunds: ['ZAKAT', 'SADAQAH'], has80G: true })
      .expect(201);
    causeId = cause.body.id;

    await api()
      .post('/giving/donations')
      .set(auth(customer))
      .send({ causeId, fund: 'LILLAH', amountPaise: 10_000 })
      .expect(400); // cause not approved for Lillah

    const d = await api()
      .post('/giving/donations')
      .set(auth(customer))
      .send({ causeId, fund: 'ZAKAT', amountPaise: calc.body.zakatDue })
      .expect(201);
    const co = await api().post('/payments/checkout').set(auth(customer)).send({ purpose: 'DONATION', referenceId: d.body.id }).expect(201);
    await api().post('/payments/dev/capture').set(auth(customer)).send({ providerOrderId: co.body.providerOrderId }).expect(200);

    const owed = await pool.query(
      `SELECT a.fund, SUM(l.credit_paise) - SUM(l.debit_paise) AS bal FROM journal_lines l
         JOIN ledger_accounts a ON a.id = l.account_id WHERE a.code = $1 GROUP BY a.fund`,
      [`ZAKAT:PAYABLE_TO_CAUSE:${causeId}`],
    );
    expect(owed.rows[0].fund).toBe('ZAKAT');
    expect(Number(owed.rows[0].bal)).toBe(880_000);
  });

  it('enforces ledger rules in the database itself', async () => {
    const client = await pool.connect();
    try {
      const accts = await client.query(
        `SELECT id, code FROM ledger_accounts WHERE code IN ('ZAKAT:PSP_CLEARING', 'OPERATING:COMMISSION_REVENUE', 'OPERATING:PSP_CLEARING')`,
      );
      const id = (code: string) => accts.rows.find((r) => r.code === code).id;

      const attempt = async (lines: [string, number, number][]) => {
        await client.query('BEGIN');
        try {
          const e = await client.query(`INSERT INTO journal_entries (description, reference) VALUES ('test', 'test') RETURNING id`);
          for (const [code, d, c] of lines) {
            await client.query(
              `INSERT INTO journal_lines (entry_id, account_id, debit_paise, credit_paise) VALUES ($1, $2, $3, $4)`,
              [e.rows[0].id, id(code), d, c],
            );
          }
          await client.query('COMMIT');
          return 'committed';
        } catch (err) {
          await client.query('ROLLBACK');
          return (err as Error).message;
        }
      };

      expect(await attempt([['OPERATING:PSP_CLEARING', 100, 0], ['OPERATING:COMMISSION_REVENUE', 0, 99]])).toMatch(/does not balance/);
      expect(await attempt([['ZAKAT:PSP_CLEARING', 100, 0], ['OPERATING:COMMISSION_REVENUE', 0, 100]])).toMatch(/mixes funds/);
      expect(await client.query('DELETE FROM journal_lines').catch((e: Error) => e.message)).toMatch(/append-only/);
    } finally {
      client.release();
    }
  });

  it('serves prayer times and Qibla publicly', async () => {
    const r = await api().get('/prayer/times?lat=17.385&lng=78.4867&date=2027-02-10&school=HANAFI').expect(200);
    expect(Object.keys(r.body.times)).toEqual(['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha']);
    expect(r.headers['cache-control']).toContain('public');
    await api().get('/prayer/qibla?lat=17.385&lng=78.4867').expect(200);
    await api().get('/prayer/times?lat=999&lng=0').expect(400);
  });

  it('lets an admin add a hafiz directly, with a store, without an application', async () => {
    const body = {
      phone: '+919800000050',
      displayName: 'Hafiz Yusuf',
      roles: ['HAFIZ', 'QARI'],
      school: 'SHAFII',
      gender: 'MALE',
      languages: ['ml', 'ar'],
      city: 'Kozhikode',
      store: { slug: 'hafiz-yusuf', name: 'Hafiz Yusuf Quran Classes' },
    };
    await api().post('/admin/scholars').set(auth(customer)).send(body).expect(403);
    const r = await api().post('/admin/scholars').set(auth(admin)).send(body).expect(201);
    expect(r.body.scholar.verificationStatus).toBe('APPROVED');
    expect(r.body.storefront.slug).toBe('hafiz-yusuf');
    await api().post('/admin/scholars').set(auth(admin)).send(body).expect(409);

    const found = await api().get('/scholars?role=HAFIZ&city=kozhikode').expect(200);
    expect(found.body.map((s: { displayName: string }) => s.displayName)).toContain('Hafiz Yusuf');

    // The hafiz signs in with their phone and already has a store.
    const hafiz = await login('+919800000050');
    expect((await api().get('/storefronts/me').set(auth(hafiz)).expect(200)).body.slug).toBe('hafiz-yusuf');

    // A scholar can be added with only an email, and signs in with it.
    const noPhone = { ...body, phone: undefined, store: undefined, displayName: 'Ustadha Noor', email: 'Ustadha.Noor@Example.com' };
    await api().post('/admin/scholars').set(auth(admin)).send({ ...noPhone, email: undefined }).expect(400);
    await api().post('/admin/scholars').set(auth(admin)).send(noPhone).expect(201);
    const code = (await api().post('/auth/email/request').send({ email: 'ustadha.noor@example.com' }).expect(200)).body.devCode;
    const noor = await api().post('/auth/email/verify').send({ email: 'ustadha.noor@example.com', code }).expect(200);
    expect(noor.body.user.roles).toContain('SCHOLAR');

    const stores = await api().get('/admin/storefronts').set(auth(admin)).expect(200);
    const storeId = stores.body.find((x: { slug: string }) => x.slug === 'hafiz-yusuf').id;

    // Admin-added products go live straight away.
    const p = await api()
      .post(`/admin/storefronts/${storeId}/listings`)
      .set(auth(admin))
      .send({ type: 'PHYSICAL', title: 'Tajweed Quran (Arabic)', pricePaise: 89_900, stock: 25 })
      .expect(201);
    expect(p.body.status).toBe('LIVE');

    // The seller adds a product too; it waits for review.
    const own = await api()
      .post('/listings')
      .set(auth(hafiz))
      .send({ type: 'DIGITAL', title: 'Recorded tajweed course', pricePaise: 49_900 })
      .expect(201);
    expect(own.body.status).toBe('PENDING_REVIEW');
    const mine = await api().get('/listings/mine').set(auth(hafiz)).expect(200);
    expect(mine.body).toHaveLength(2);

    // The shop shows only live products from approved stores.
    const shop = await api().get('/listings').expect(200);
    const titles = shop.body.map((l: { title: string }) => l.title);
    expect(titles).toContain('Tajweed Quran (Arabic)');
    expect(titles).not.toContain('Recorded tajweed course');
    expect(titles).not.toContain('Quran khwani at home'); // services are booked, not sold in the shop
    const searched = await api().get('/listings?q=tajweed&store=hafiz-yusuf').expect(200);
    expect(searched.body).toHaveLength(1);
    expect(searched.body[0].store.slug).toBe('hafiz-yusuf');
  });

  it('sorts products into categories and sells classes with a timetable and seats', async () => {
    const hafiz = await login('+919800000050');
    await api()
      .post('/listings')
      .set(auth(hafiz))
      .send({ type: 'PHYSICAL', title: 'Rug', pricePaise: 1000, stock: 1, category: 'NOT_A_CATEGORY' })
      .expect(400);
    await api()
      .post('/listings')
      .set(auth(hafiz))
      .send({ type: 'CLASS', title: 'Tajweed without timetable', pricePaise: 150_000, durationMinutes: 45 })
      .expect(400);

    const schedule = {
      subject: 'TAJWEED', days: [1, 3, 5], startTime: '11:00', level: 'BEGINNER',
      mode: 'ONLINE', teacherGender: 'MALE', audience: 'ALL',
    };
    await api()
      .post('/listings')
      .set(auth(hafiz))
      .send({ type: 'CLASS', title: 'Bad time', pricePaise: 150_000, durationMinutes: 45, stock: 1, classSchedule: { ...schedule, startTime: '25:00' } })
      .expect(400);
    const cls = await api()
      .post('/listings')
      .set(auth(hafiz))
      .send({ type: 'CLASS', title: 'Tajweed circle', pricePaise: 150_000, durationMinutes: 45, stock: 1, classSchedule: schedule })
      .expect(201);
    const mat = await api()
      .post('/listings')
      .set(auth(hafiz))
      .send({ type: 'PHYSICAL', title: 'Travel prayer mat', pricePaise: 34_900, stock: 5, category: 'PRAYER_MATS' })
      .expect(201);
    for (const id of [cls.body.id, mat.body.id]) {
      await api().post(`/admin/listings/${id}/review`).set(auth(admin)).send({ approve: true }).expect(200);
    }

    const mats = await api().get('/listings?category=PRAYER_MATS').expect(200);
    expect(mats.body.map((l: { title: string }) => l.title)).toEqual(['Travel prayer mat']);
    const classes = await api().get('/listings?types=CLASS').expect(200);
    expect(classes.body[0].classSchedule.days).toEqual([1, 3, 5]);
    expect(classes.body[0].teacher.name).toBe('Hafiz Yusuf');
    expect((await api().get(`/listings/${cls.body.id}`).expect(200)).body.store.slug).toBe('hafiz-yusuf');

    // Enrol for 3 months: one seat, three months' fee.
    const o = await api()
      .post('/orders')
      .set(auth(customer))
      .send({ items: [{ listingId: cls.body.id, quantity: 3 }] })
      .expect(201);
    expect(o.body.totalPaise).toBe(450_000);
    expect(o.body.subOrders[0].commissionPaise).toBe(90_000); // 20% Basic plan on classes
    // The only seat is taken.
    await api().post('/orders').set(auth(customer)).send({ items: [{ listingId: cls.body.id, quantity: 1 }] }).expect(409);
  });

  it('returns the five daily prayers and a monthly timetable', async () => {
    const r = await api().get('/prayer/times?lat=17.385&lng=78.4867&date=2027-02-10&school=HANAFI').expect(200);
    expect(r.body.prayers.map((p: { name: string }) => p.name)).toEqual(['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha']);
    expect(r.body.sunrise).toMatch(/^\d{2}:\d{2}$/);
    const m = await api().get('/prayer/month?lat=17.385&lng=78.4867&month=2027-02&school=HANAFI').expect(200);
    expect(m.body.days).toHaveLength(28);
    expect(Object.keys(m.body.days[0])).toEqual(['date', 'hijri', 'sunrise', 'fajr', 'dhuhr', 'asr', 'maghrib', 'isha']);
    await api().get('/prayer/month?lat=17.385&lng=78.4867&month=2027-13').expect(400);
  });

  it('creates a user only after a successful OTP', async () => {
    const db = drizzle(pool);
    const rows = await db.select().from(users);
    expect(rows.length).toBe(10); // 7 by phone, 2 by email, 1 scholar added by email
  });
});
