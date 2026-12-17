import {
  InvalidBookingTransition,
  allowedBookingActions,
  applyBps,
  calculateZakat,
  isTerminalBookingStatus,
  nextBookingStatus,
  splitCommission,
} from './index';

describe('booking state machine', () => {
  it('follows the happy path from payment to settlement', () => {
    let s = nextBookingStatus('AWAITING_PAYMENT', 'PAYMENT_CAPTURED');
    s = nextBookingStatus(s, 'SCHOLAR_ACCEPT');
    s = nextBookingStatus(s, 'SCHOLAR_EN_ROUTE');
    s = nextBookingStatus(s, 'START');
    s = nextBookingStatus(s, 'COMPLETE');
    s = nextBookingStatus(s, 'SETTLE');
    expect(s).toBe('SETTLED');
    expect(isTerminalBookingStatus(s)).toBe(true);
  });

  it('refunds a no-show', () => {
    expect(nextBookingStatus('CONFIRMED', 'MARK_NO_SHOW')).toBe('NO_SHOW');
    expect(nextBookingStatus('NO_SHOW', 'REFUND')).toBe('REFUNDED');
  });

  it('rejects illegal transitions', () => {
    expect(() => nextBookingStatus('AWAITING_PAYMENT', 'COMPLETE')).toThrow(InvalidBookingTransition);
    expect(() => nextBookingStatus('SETTLED', 'REFUND')).toThrow(InvalidBookingTransition);
  });

  it('lists allowed actions', () => {
    expect(allowedBookingActions('IN_PROGRESS').sort()).toEqual(['COMPLETE', 'RAISE_DISPUTE']);
  });
});

describe('money', () => {
  it('applies basis points with half-up rounding', () => {
    expect(applyBps(10_000, 2000)).toBe(2000);
    expect(applyBps(333, 1500)).toBe(50); // 49.95 -> 50
  });
});

describe('zakat', () => {
  const rates = { goldPerGramPaise: 750_000, silverPerGramPaise: 9_000 }; // illustrative rates
  const none = {
    cash: 0,
    goldGrams: 0,
    silverGrams: 0,
    investments: 0,
    businessInventory: 0,
    receivables: 0,
    otherAssets: 0,
  };

  it('is zero below the nisab', () => {
    const r = calculateZakat({ ...none, cash: 100_000 }, { debtsDueNow: 0 }, rates, 'SILVER');
    expect(r.meetsNisab).toBe(false);
    expect(r.zakatDue).toBe(0);
  });

  it('is 2.5% of zakatable wealth above the nisab', () => {
    const r = calculateZakat(
      { ...none, cash: 10_000_000, goldGrams: 10 },
      { debtsDueNow: 2_000_000 },
      rates,
      'SILVER',
    );
    // 1,00,000 + 10g x 7,500 = 1,75,000 rupees, minus 20,000 debts = 1,55,000
    expect(r.zakatableWealth).toBe(15_500_000);
    expect(r.zakatDue).toBe(387_500);
    expect(r.nisabValue).toBe(Math.round(612.36 * 9_000));
  });

  it('uses the gold nisab when asked', () => {
    const r = calculateZakat({ ...none, cash: 10_000_000 }, { debtsDueNow: 0 }, rates, 'GOLD');
    expect(r.nisabValue).toBe(Math.round(87.48 * 750_000));
    expect(r.meetsNisab).toBe(false);
  });

  it('rejects fractional paise', () => {
    expect(() =>
      calculateZakat({ ...none, cash: 10.5 }, { debtsDueNow: 0 }, rates),
    ).toThrow();
  });
});

describe('commission', () => {
  it('charges the plan rate by listing type', () => {
    expect(splitCommission(100_000, 'BASIC', 'SERVICE')).toEqual({
      grossPaise: 100_000,
      commissionBps: 2000,
      commissionPaise: 20_000,
      sellerPaise: 80_000,
    });
    expect(splitCommission(100_000, 'PRO', 'PHYSICAL').commissionPaise).toBe(10_000);
  });
});
