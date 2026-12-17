import { ListingType, SellerPlan } from './enums';
import { Paise, applyBps } from './money';

/**
 * Seller plans and commission. Rates are starting assumptions from the
 * architecture document and are expected to change, so they live here in one
 * place and every order records the rate it was charged at.
 */

export interface PlanTerms {
  monthlyFeePaise: Paise;
  serviceCommissionBps: number; // services, consultations, classes
  productCommissionBps: number; // digital and physical products
}

export const PLAN_TERMS: Record<SellerPlan, PlanTerms> = {
  BASIC: { monthlyFeePaise: 0, serviceCommissionBps: 2000, productCommissionBps: 1500 },
  PRO: { monthlyFeePaise: 99_900, serviceCommissionBps: 1200, productCommissionBps: 1000 },
  INSTITUTION: { monthlyFeePaise: 299_900, serviceCommissionBps: 1000, productCommissionBps: 800 },
};

export function commissionBpsFor(plan: SellerPlan, type: ListingType): number {
  const terms = PLAN_TERMS[plan];
  return type === 'DIGITAL' || type === 'PHYSICAL'
    ? terms.productCommissionBps
    : terms.serviceCommissionBps;
}

export interface CommissionSplit {
  grossPaise: Paise;
  commissionBps: number;
  commissionPaise: Paise;
  sellerPaise: Paise;
}

export function splitCommission(gross: Paise, plan: SellerPlan, type: ListingType): CommissionSplit {
  const bps = commissionBpsFor(plan, type);
  const commission = applyBps(gross, bps);
  return {
    grossPaise: gross,
    commissionBps: bps,
    commissionPaise: commission,
    sellerPaise: gross - commission,
  };
}
