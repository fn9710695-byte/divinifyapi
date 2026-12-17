/**
 * All money is stored as whole paise (1 rupee = 100 paise). Never use floats
 * for amounts; convert only at the edges (display, provider APIs).
 */

export type Paise = number;

export function assertPaise(value: number, label = 'amount'): asserts value is Paise {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`${label} must be a non-negative whole number of paise, got ${value}`);
  }
}

export function rupeesToPaise(rupees: number): Paise {
  return Math.round(rupees * 100);
}

export function formatINR(paise: Paise): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
  }).format(paise / 100);
}

/** Percentage of an amount, in basis points (1% = 100 bps), rounded half up. */
export function applyBps(amount: Paise, bps: number): Paise {
  return Math.floor((amount * bps + 5000) / 10000);
}
