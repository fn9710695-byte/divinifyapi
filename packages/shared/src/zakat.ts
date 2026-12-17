import { Paise, assertPaise } from './money';

/**
 * Zakat calculator.
 *
 * This implements the common method: zakatable wealth (assets minus debts due
 * now) is compared with the nisab, and if it reaches the nisab, Zakat is 2.5%.
 * The nisab basis (gold or silver) and which assets count must be approved by
 * the Shariah advisory board; the rule version is returned with every result.
 */

export const ZAKAT_RULES_VERSION = '2026-12-draft';

/** Nisab weights in grams. */
export const NISAB_GOLD_GRAMS = 87.48;
export const NISAB_SILVER_GRAMS = 612.36;
export const ZAKAT_RATE_BPS = 250; // 2.5%

export type NisabBasis = 'GOLD' | 'SILVER';

export interface ZakatAssets {
  cash: Paise; // cash in hand and in bank accounts
  goldGrams: number;
  silverGrams: number;
  investments: Paise; // shares, mutual funds (market value of the zakatable portion)
  businessInventory: Paise; // stock held for sale, at sale value
  receivables: Paise; // money owed to you that you expect to get back
  otherAssets: Paise;
}

export interface ZakatLiabilities {
  debtsDueNow: Paise; // debts and bills due now
}

export interface MetalRates {
  goldPerGramPaise: Paise;
  silverPerGramPaise: Paise;
}

export interface ZakatResult {
  rulesVersion: string;
  nisabBasis: NisabBasis;
  nisabValue: Paise;
  totalAssets: Paise;
  zakatableWealth: Paise;
  meetsNisab: boolean;
  zakatDue: Paise;
}

export function calculateZakat(
  assets: ZakatAssets,
  liabilities: ZakatLiabilities,
  rates: MetalRates,
  nisabBasis: NisabBasis = 'SILVER',
): ZakatResult {
  for (const [key, value] of Object.entries({
    cash: assets.cash,
    investments: assets.investments,
    businessInventory: assets.businessInventory,
    receivables: assets.receivables,
    otherAssets: assets.otherAssets,
    debtsDueNow: liabilities.debtsDueNow,
    goldPerGramPaise: rates.goldPerGramPaise,
    silverPerGramPaise: rates.silverPerGramPaise,
  })) {
    assertPaise(value, key);
  }
  if (assets.goldGrams < 0 || assets.silverGrams < 0) {
    throw new Error('Metal weights cannot be negative');
  }

  const goldValue = Math.round(assets.goldGrams * rates.goldPerGramPaise);
  const silverValue = Math.round(assets.silverGrams * rates.silverPerGramPaise);

  const totalAssets =
    assets.cash +
    goldValue +
    silverValue +
    assets.investments +
    assets.businessInventory +
    assets.receivables +
    assets.otherAssets;

  const zakatableWealth = Math.max(0, totalAssets - liabilities.debtsDueNow);

  const nisabValue =
    nisabBasis === 'GOLD'
      ? Math.round(NISAB_GOLD_GRAMS * rates.goldPerGramPaise)
      : Math.round(NISAB_SILVER_GRAMS * rates.silverPerGramPaise);

  const meetsNisab = zakatableWealth >= nisabValue && zakatableWealth > 0;
  // Round up to the next paisa so the obligation is never under-paid.
  const zakatDue = meetsNisab ? Math.ceil((zakatableWealth * ZAKAT_RATE_BPS) / 10000) : 0;

  return {
    rulesVersion: ZAKAT_RULES_VERSION,
    nisabBasis,
    nisabValue,
    totalAssets,
    zakatableWealth,
    meetsNisab,
    zakatDue,
  };
}
