import { safeStartupMessage } from './startup-failure';
import { sendFailureHint } from './auth/auth.service';
import { createHmac } from 'crypto';
import { LedgerService, Accounts } from './ledger/ledger.service';
import { ListingsService } from './listings/listings.service';
import { planSubOrders } from './orders/orders.service';
import { verifyCheckoutSignature, verifyWebhookSignature } from './payments/razorpay.client';
import { PrayerService } from './prayer/prayer.service';
import { StorefrontsService } from './storefronts/storefronts.service';

describe('Razorpay signatures', () => {
  const secret = 'whsec_test';
  const body = JSON.stringify({ event: 'payment.captured' });
  const sig = createHmac('sha256', secret).update(body).digest('hex');

  it('accepts a correctly signed webhook', () => {
    expect(verifyWebhookSignature(body, sig, secret)).toBe(true);
  });

  it('rejects a tampered body or wrong signature', () => {
    expect(verifyWebhookSignature(body + ' ', sig, secret)).toBe(false);
    expect(verifyWebhookSignature(body, 'deadbeef', secret)).toBe(false);
    expect(verifyWebhookSignature(body, 'not-hex', secret)).toBe(false);
  });

  it('verifies checkout signatures', () => {
    const s = createHmac('sha256', 'key_secret').update('order_1|pay_1').digest('hex');
    expect(verifyCheckoutSignature('order_1', 'pay_1', s, 'key_secret')).toBe(true);
    expect(verifyCheckoutSignature('order_1', 'pay_2', s, 'key_secret')).toBe(false);
  });
});

describe('LedgerService.validate', () => {
  const held = Accounts.customerFundsHeld();
  const clearing = Accounts.pspClearing('OPERATING');

  it('accepts a balanced entry in one fund', () => {
    expect(() =>
      LedgerService.validate([
        { account: clearing, debit: 1000 },
        { account: held, credit: 1000 },
      ]),
    ).not.toThrow();
  });

  it('rejects unbalanced entries', () => {
    expect(() =>
      LedgerService.validate([
        { account: clearing, debit: 1000 },
        { account: held, credit: 999 },
      ]),
    ).toThrow(/does not balance/);
  });

  it('rejects moving money between funds', () => {
    expect(() =>
      LedgerService.validate([
        { account: Accounts.pspClearing('ZAKAT'), debit: 1000 },
        { account: Accounts.commissionRevenue(), credit: 1000 },
      ]),
    ).toThrow(/between funds/);
  });

  it('rejects lines that are both or neither side, or fractional', () => {
    expect(() =>
      LedgerService.validate([
        { account: clearing, debit: 10, credit: 10 },
        { account: held, credit: 0 },
      ]),
    ).toThrow();
    expect(() =>
      LedgerService.validate([
        { account: clearing, debit: 10.5 },
        { account: held, credit: 10.5 },
      ]),
    ).toThrow(/whole paise/);
  });
});

describe('planSubOrders', () => {
  const base = { status: 'LIVE', plan: 'BASIC' as const };
  const rows = [
    { ...base, id: 'a', storefrontId: 's1', title: 'Book', pricePaise: 50_000, type: 'PHYSICAL' as const },
    { ...base, id: 'b', storefrontId: 's1', title: 'Lecture', pricePaise: 20_000, type: 'DIGITAL' as const },
    { ...base, id: 'c', storefrontId: 's2', title: 'Mat', pricePaise: 80_000, type: 'PHYSICAL' as const, plan: 'PRO' as const },
    { ...base, id: 'd', storefrontId: 's2', title: 'Nikah', pricePaise: 100_000, type: 'SERVICE' as const },
  ];

  it('splits a cart into one sub-order per seller with plan commission', () => {
    const plan = planSubOrders(
      [
        { listingId: 'a', quantity: 2 },
        { listingId: 'b', quantity: 1 },
        { listingId: 'c', quantity: 1 },
      ],
      rows,
    );
    expect(plan).toHaveLength(2);
    const s1 = plan.find((p) => p.storefrontId === 's1')!;
    expect(s1.grossPaise).toBe(120_000);
    expect(s1.commissionPaise).toBe(18_000); // 15% on products, Basic plan
    expect(s1.sellerPaise).toBe(102_000);
    const s2 = plan.find((p) => p.storefrontId === 's2')!;
    expect(s2.commissionPaise).toBe(8_000); // 10% on products, Pro plan
  });

  it('allows classes in the cart at the service commission rate', () => {
    const cls = [{ ...base, id: 'k', storefrontId: 's3', title: 'Tajweed', pricePaise: 150_000, type: 'CLASS' as const }];
    const [p] = planSubOrders([{ listingId: 'k', quantity: 2 }], cls);
    expect(p.grossPaise).toBe(300_000);
    expect(p.commissionPaise).toBe(60_000);
  });

  it('refuses services in the cart', () => {
    expect(() => planSubOrders([{ listingId: 'd', quantity: 1 }], rows)).toThrow(/book it/);
  });

  it('refuses unknown listings', () => {
    expect(() => planSubOrders([{ listingId: 'zzz', quantity: 1 }], rows)).toThrow(/not available/);
  });
});

describe('storefront and listing rules', () => {
  it('validates store addresses', () => {
    expect(() => StorefrontsService.validateSlug('mufti-ahmed-hyderabad')).not.toThrow();
    expect(() => StorefrontsService.validateSlug('Mufti Ahmed')).toThrow();
    expect(() => StorefrontsService.validateSlug('admin')).toThrow(/Divinifyy's own pages/);
    expect(() => StorefrontsService.validateSlug('a--b')).toThrow();
  });

  it('flags outcome promises for closer review', () => {
    expect(ListingsService.needsCloserReview({ title: 'Taweez with guaranteed results' })).toMatch(/guaranteed/);
    expect(ListingsService.needsCloserReview({ title: 'Quran khwani' })).toBeNull();
  });

  it('requires duration for services and stock for physical goods', () => {
    expect(() => ListingsService.validate({ type: 'SERVICE', pricePaise: 100 })).toThrow(/duration/);
    expect(() => ListingsService.validate({ type: 'PHYSICAL', pricePaise: 100 })).toThrow(/stock/);
    expect(() => ListingsService.validate({ type: 'DIGITAL', pricePaise: 100, stock: 5 })).toThrow(/Only physical/);
    expect(() => ListingsService.validate({ type: 'CLASS', pricePaise: 100, durationMinutes: 30 })).toThrow(/timetable/);
  });
});

describe('PrayerService', () => {
  const prayer = new PrayerService();
  const hyderabad = { latitude: 17.385, longitude: 78.4867, timeZone: 'Asia/Kolkata', date: '2027-02-10' };

  it('returns six ordered prayer times', () => {
    const r = prayer.times({ ...hyderabad, method: 'KARACHI', school: 'HANAFI' });
    const order = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
    const utc = order.map((k) => Date.parse(r.utc[k]));
    expect([...utc].sort((a, b) => a - b)).toEqual(utc);
    expect(r.times.fajr).toMatch(/^0[4-6]:\d{2}$/);
    expect(r.times.maghrib).toMatch(/^1[78]:\d{2}$/);
    expect(r.ramadan.iftar).toBe(r.times.maghrib);
  });

  it('puts Hanafi Asr later than the standard Asr', () => {
    const hanafi = prayer.times({ ...hyderabad, method: 'KARACHI', school: 'HANAFI' });
    const shafii = prayer.times({ ...hyderabad, method: 'KARACHI', school: 'SHAFII' });
    expect(Date.parse(hanafi.utc.asr)).toBeGreaterThan(Date.parse(shafii.utc.asr));
  });

  it('gives a Hijri date and a Qibla bearing towards Makkah (west-north-west from India)', () => {
    const r = prayer.times({ ...hyderabad, method: 'KARACHI' });
    expect(r.hijri.text).toMatch(/AH/);
    const { bearing } = prayer.qibla(hyderabad.latitude, hyderabad.longitude);
    expect(bearing).toBeGreaterThan(270);
    expect(bearing).toBeLessThan(300);
  });
});

describe('start-up failure messages', () => {
  it('never shows a connection string or password', () => {
    const m = safeStartupMessage(new Error('connect ENOTFOUND db.example.com postgresql://user:p4ss@db.example.com/neondb'));
    expect(m).not.toContain('p4ss');
    expect(m).toContain('[address hidden]');
  });
  it('explains a wrong database password in plain words', () => {
    expect(safeStartupMessage(new Error('password authentication failed for user "neondb_owner"'))).toMatch(/database password is wrong/);
  });
  it('names missing settings', () => {
    expect(safeStartupMessage(new Error('Missing required environment variables: JWT_SECRET'))).toMatch(/JWT_SECRET.*Add them in Vercel/);
  });
});

describe('email send failure hints', () => {
  it('explains a rejected Gmail login without secrets', () => {
    const h = sendFailureHint(Object.assign(new Error('Invalid login: 535-5.7.8 Username and Password not accepted'), { code: 'EAUTH', responseCode: 535 }));
    expect(h).toMatch(/Gmail rejected the sign-in/);
  });
  it('explains a connection problem', () => {
    expect(sendFailureHint(Object.assign(new Error('Connection timeout'), { code: 'ETIMEDOUT' }))).toMatch(/connect to Gmail/);
  });
  it('names the email service and its settings', () => {
    const h = sendFailureHint(Object.assign(new Error('535 Authentication failed'), { code: 'EAUTH', provider: 'the email service' }));
    expect(h).toMatch(/SMTP_USER and SMTP_PASS/);
  });
  it('says nothing for unknown errors', () => {
    expect(sendFailureHint(new Error('something else'))).toBe('');
  });
});

describe('listedAdmins', () => {
  // Imported lazily so the rest of this file doesn't need the auth module.
  const { listedAdmins } = require('./auth/auth.service') as typeof import('./auth/auth.service');
  it('accepts the list however it was typed into Vercel', () => {
    expect(listedAdmins(' "Owner@Gmail.com" ; second@x.in\nthird@y.org, ', 'email')).toEqual([
      'owner@gmail.com',
      'second@x.in',
      'third@y.org',
    ]);
    expect(listedAdmins(undefined, 'email')).toEqual([]);
  });
});
