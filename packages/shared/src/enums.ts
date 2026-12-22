/**
 * Domain vocabulary shared by the API, web and mobile apps.
 * Keep these in step with the Prisma enums in apps/api/prisma/schema.prisma.
 */

export const FAITHS = ['ISLAM', 'HINDUISM', 'CHRISTIANITY'] as const;
export type Faith = (typeof FAITHS)[number];

/** Schools of thought. The platform takes no side: users and scholars pick their own. */
export const SCHOOLS = [
  'HANAFI',
  'SHAFII',
  'MALIKI',
  'HANBALI',
  'JAFARI',
  'OTHER',
] as const;
export type School = (typeof SCHOOLS)[number];

export const SCHOLAR_ROLES = [
  'IMAM',
  'ALIM',
  'ALIMAH',
  'MUFTI',
  'QARI',
  'HAFIZ',
  'QAZI',
  'TEACHER',
  'COUNSELLOR',
  'SELLER',
] as const;
export type ScholarRole = (typeof SCHOLAR_ROLES)[number];

export const LISTING_TYPES = [
  'SERVICE',
  'CONSULTATION',
  'CLASS',
  'DIGITAL',
  'PHYSICAL',
] as const;
export type ListingType = (typeof LISTING_TYPES)[number];

/**
 * Ledger funds. Money never moves between funds: Zakat stays Zakat from the
 * donor's payment until it reaches the cause.
 */
export const FUNDS = ['OPERATING', 'ZAKAT', 'SADAQAH', 'FITRAH', 'QURBANI', 'LILLAH'] as const;
export type Fund = (typeof FUNDS)[number];

export const DONATION_FUNDS: readonly Fund[] = ['ZAKAT', 'SADAQAH', 'FITRAH', 'QURBANI', 'LILLAH'];

export const SELLER_PLANS = ['BASIC', 'PRO', 'INSTITUTION'] as const;
export type SellerPlan = (typeof SELLER_PLANS)[number];

/** Prayer-time calculation methods supported by the prayer engine. */
export const PRAYER_METHODS = [
  'MUSLIM_WORLD_LEAGUE',
  'KARACHI',
  'NORTH_AMERICA',
  'UMM_AL_QURA',
  'EGYPTIAN',
] as const;
export type PrayerMethod = (typeof PRAYER_METHODS)[number];

/**
 * Whether new partners (sellers, teachers, hafiz) are approved straight away
 * and their products go live without an admin check. On unless the main site
 * sets AUTO_APPROVE_PARTNERS=false.
 */
export function autoApprovePartners(value: unknown): boolean {
  return !/^(false|0|no|off)$/i.test(String(value ?? '').trim());
}
