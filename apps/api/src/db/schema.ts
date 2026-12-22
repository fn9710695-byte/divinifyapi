/**
 * Divinifyy core schema (Drizzle ORM, PostgreSQL).
 *
 * Conventions
 * - Money is stored as whole paise in integer columns, never decimals.
 * - Each module owns its own tables; other modules go through its service.
 * - Enum values mirror packages/shared/src/enums.ts.
 */
import {
  bigint,
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import {
  BOOKING_STATUSES,
  ClassSchedule,
  FAITHS,
  FUNDS,
  LISTING_TYPES,
  SCHOLAR_ROLES,
  SCHOOLS,
  SELLER_PLANS,
} from '@divinifyy/shared';

// ---------- Enums ----------

export const faith = pgEnum('faith', FAITHS);
export const school = pgEnum('school', SCHOOLS);
export const gender = pgEnum('gender', ['FEMALE', 'MALE']);
export const userRole = pgEnum('user_role', ['CUSTOMER', 'SCHOLAR', 'ADMIN', 'SHARIAH_BOARD']);
export const scholarRole = pgEnum('scholar_role', SCHOLAR_ROLES);
export const verificationStatus = pgEnum('verification_status', [
  'PENDING',
  'IN_REVIEW',
  'APPROVED',
  'REJECTED',
  'SUSPENDED',
]);
export const sellerPlan = pgEnum('seller_plan', SELLER_PLANS);
export const listingType = pgEnum('listing_type', LISTING_TYPES);
export const listingStatus = pgEnum('listing_status', [
  'DRAFT',
  'PENDING_REVIEW',
  'LIVE',
  'REJECTED',
  'ARCHIVED',
]);
export const bookingStatus = pgEnum('booking_status', BOOKING_STATUSES);
export const orderStatus = pgEnum('order_status', ['AWAITING_PAYMENT', 'PAID', 'CANCELLED', 'REFUNDED']);
export const subOrderStatus = pgEnum('sub_order_status', [
  'AWAITING_PAYMENT',
  'PAID',
  'ACCEPTED',
  'SHIPPED',
  'DELIVERED',
  'SETTLED',
  'CANCELLED',
  'RETURNED',
]);
export const fund = pgEnum('fund', FUNDS);
export const accountType = pgEnum('account_type', ['ASSET', 'LIABILITY', 'REVENUE', 'EXPENSE']);
export const paymentPurpose = pgEnum('payment_purpose', ['BOOKING', 'ORDER', 'DONATION']);
export const paymentStatus = pgEnum('payment_status', ['CREATED', 'CAPTURED', 'FAILED', 'REFUNDED']);
export const donationStatus = pgEnum('donation_status', [
  'AWAITING_PAYMENT',
  'RECEIVED',
  'DISBURSED',
  'REFUNDED',
]);

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

// ---------- Identity and profiles ----------

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  /** E.164. Null for people who sign in by email only. */
  phone: text('phone').unique(),
  name: text('name'),
  /** Stored lower-case. Unique, so it can be used to sign in. */
  email: text('email').unique(),
  roles: userRole('roles').array().notNull().default(['CUSTOMER']),
  faith: faith('faith'),
  school: school('school'),
  language: text('language').notNull().default('en'),
  /** Preferred gender of scholars and teachers, for classes and home visits. */
  scholarGenderPref: gender('scholar_gender_pref'),
  /** Set by an admin to stop this account signing in or using the API. */
  blockedAt: timestamp('blocked_at', { withTimezone: true }),
  ...timestamps,
});

export const otpChallenges = pgTable(
  'otp_challenges',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Exactly one of phone and email is set: where the code was sent. */
    phone: text('phone'),
    email: text('email'),
    codeHash: text('code_hash').notNull(),
    attempts: integer('attempts').notNull().default(0),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    consumedAt: timestamp('consumed_at', { withTimezone: true }),
    createdAt: timestamps.createdAt,
  },
  (t) => [
    index('otp_phone_created_idx').on(t.phone, t.createdAt),
    index('otp_email_created_idx').on(t.email, t.createdAt),
  ],
);

export const adminRequestStatus = pgEnum('admin_request_status', ['PENDING', 'APPROVED', 'REJECTED']);

/** Someone asks for admin access; an existing admin approves or rejects it. */
export const adminAccessRequests = pgTable(
  'admin_access_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    note: text('note'),
    status: adminRequestStatus('status').notNull().default('PENDING'),
    decidedBy: uuid('decided_by').references(() => users.id),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    createdAt: timestamps.createdAt,
  },
  (t) => [
    index('admin_request_status_idx').on(t.status, t.createdAt),
    // One open request per person.
    uniqueIndex('admin_request_one_pending').on(t.userId).where(sql`status = 'PENDING'`),
  ],
);

export const consents = pgTable(
  'consents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    purpose: text('purpose').notNull(), // "terms", "marketing", "recording"
    version: text('version').notNull(),
    grantedAt: timestamp('granted_at', { withTimezone: true }).notNull().defaultNow(),
    withdrawnAt: timestamp('withdrawn_at', { withTimezone: true }),
  },
  (t) => [index('consent_user_purpose_idx').on(t.userId, t.purpose)],
);

export const familyMembers = pgTable('family_members', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  relation: text('relation').notNull(),
  /** Encrypted by the application before storage. */
  dateOfBirthEnc: text('date_of_birth_enc'),
  school: school('school'),
  importantDates: jsonb('important_dates'),
});

// ---------- Scholars and storefronts ----------

export const scholars = pgTable(
  'scholars',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .unique()
      .references(() => users.id),
    displayName: text('display_name').notNull(),
    faith: faith('faith').notNull(),
    school: school('school'),
    roles: scholarRole('roles').array().notNull(),
    gender: gender('gender').notNull(),
    languages: text('languages').array().notNull(),
    city: text('city').notNull(),
    latitude: doublePrecision('latitude'),
    longitude: doublePrecision('longitude'),
    travelRadiusKm: integer('travel_radius_km').notNull().default(15),
    homeVisitsAllowed: boolean('home_visits_allowed').notNull().default(false),
    verificationStatus: verificationStatus('verification_status').notNull().default('PENDING'),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    policeVerified: boolean('police_verified').notNull().default(false),
    reliabilityScore: integer('reliability_score').notNull().default(100),
    bio: text('bio'),
    ...timestamps,
  },
  (t) => [index('scholar_search_idx').on(t.faith, t.school, t.city, t.verificationStatus)],
);

export const credentials = pgTable('credentials', {
  id: uuid('id').primaryKey().defaultRandom(),
  scholarId: uuid('scholar_id')
    .notNull()
    .references(() => scholars.id, { onDelete: 'cascade' }),
  kind: text('kind').notNull(), // "alimiyyah", "ijazah", "mosque_letter"
  issuer: text('issuer'),
  /** Key in the encrypted KYC bucket; never a public URL. */
  documentKey: text('document_key').notNull(),
  reviewedBy: uuid('reviewed_by'),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
  approved: boolean('approved'),
});

export const storefronts = pgTable('storefronts', {
  id: uuid('id').primaryKey().defaultRandom(),
  scholarId: uuid('scholar_id')
    .notNull()
    .unique()
    .references(() => scholars.id),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  tagline: text('tagline'),
  about: text('about'),
  bannerKey: text('banner_key'),
  plan: sellerPlan('plan').notNull().default('BASIC'),
  ...timestamps,
});

export const follows = pgTable(
  'follows',
  {
    storefrontId: uuid('storefront_id')
      .notNull()
      .references(() => storefronts.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamps.createdAt,
  },
  (t) => [primaryKey({ columns: [t.storefrontId, t.userId] })],
);

export const listings = pgTable(
  'listings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    storefrontId: uuid('storefront_id')
      .notNull()
      .references(() => storefronts.id),
    type: listingType('type').notNull(),
    title: text('title').notNull(),
    description: text('description'),
    pricePaise: integer('price_paise').notNull(),
    durationMinutes: integer('duration_minutes'),
    /** Physical products: units in stock. Classes: seats left. Null = not tracked. */
    stock: integer('stock'),
    /** Shop category (packages/shared PRODUCT_CATEGORIES), for products. */
    category: text('category'),
    /** Weekly timetable, for classes (packages/shared ClassSchedule). */
    classSchedule: jsonb('class_schedule').$type<ClassSchedule>(),
    status: listingStatus('status').notNull().default('PENDING_REVIEW'),
    reviewNote: text('review_note'),
    ...timestamps,
  },
  (t) => [
    index('listing_store_status_idx').on(t.storefrontId, t.status),
    index('listing_category_idx').on(t.category, t.status),
  ],
);

// ---------- Bookings ----------

export const bookings = pgTable(
  'bookings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => users.id),
    scholarId: uuid('scholar_id')
      .notNull()
      .references(() => scholars.id),
    listingId: uuid('listing_id')
      .notNull()
      .references(() => listings.id),
    status: bookingStatus('status').notNull().default('AWAITING_PAYMENT'),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    address: text('address'),
    amountPaise: integer('amount_paise').notNull(),
    commissionBps: integer('commission_bps').notNull(),
    /** Codes the customer reads out to start and finish a home visit. */
    startCode: text('start_code').notNull(),
    endCode: text('end_code').notNull(),
    ...timestamps,
  },
  (t) => [
    index('booking_scholar_starts_idx').on(t.scholarId, t.startsAt),
    index('booking_customer_idx').on(t.customerId, t.createdAt),
  ],
);

export const bookingEvents = pgTable(
  'booking_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id),
    action: text('action').notNull(),
    fromStatus: bookingStatus('from_status').notNull(),
    toStatus: bookingStatus('to_status').notNull(),
    actorId: uuid('actor_id'),
    note: text('note'),
    createdAt: timestamps.createdAt,
  },
  (t) => [index('booking_event_idx').on(t.bookingId, t.createdAt)],
);

// ---------- Marketplace orders (multi-seller cart) ----------

export const orders = pgTable('orders', {
  id: uuid('id').primaryKey().defaultRandom(),
  customerId: uuid('customer_id')
    .notNull()
    .references(() => users.id),
  status: orderStatus('status').notNull().default('AWAITING_PAYMENT'),
  totalPaise: integer('total_paise').notNull(),
  shippingAddress: text('shipping_address'),
  ...timestamps,
});

export const subOrders = pgTable(
  'sub_orders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id),
    storefrontId: uuid('storefront_id')
      .notNull()
      .references(() => storefronts.id),
    status: subOrderStatus('status').notNull().default('AWAITING_PAYMENT'),
    grossPaise: integer('gross_paise').notNull(),
    commissionPaise: integer('commission_paise').notNull(),
    sellerPaise: integer('seller_paise').notNull(),
    ...timestamps,
  },
  (t) => [index('sub_order_store_status_idx').on(t.storefrontId, t.status)],
);

export const orderItems = pgTable('order_items', {
  id: uuid('id').primaryKey().defaultRandom(),
  subOrderId: uuid('sub_order_id')
    .notNull()
    .references(() => subOrders.id),
  listingId: uuid('listing_id')
    .notNull()
    .references(() => listings.id),
  /** Copied at purchase time so later edits to the listing don't change the order. */
  title: text('title').notNull(),
  unitPricePaise: integer('unit_price_paise').notNull(),
  quantity: integer('quantity').notNull(),
  commissionBps: integer('commission_bps').notNull(),
});

// ---------- Payments ----------

export const payments = pgTable(
  'payments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    purpose: paymentPurpose('purpose').notNull(),
    referenceId: uuid('reference_id').notNull(), // booking, order or donation id
    amountPaise: integer('amount_paise').notNull(),
    currency: text('currency').notNull().default('INR'),
    status: paymentStatus('status').notNull().default('CREATED'),
    providerOrderId: text('provider_order_id').notNull().unique(),
    providerPaymentId: text('provider_payment_id').unique(),
    ...timestamps,
  },
  (t) => [index('payment_ref_idx').on(t.purpose, t.referenceId)],
);

/** Every webhook already processed, so a retried webhook is applied only once. */
export const webhookEvents = pgTable('webhook_events', {
  id: text('id').primaryKey(), // provider event id
  provider: text('provider').notNull(),
  type: text('type').notNull(),
  receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
});

// ---------- Ledger (double entry, fund-segregated) ----------

export const ledgerAccounts = pgTable('ledger_accounts', {
  id: uuid('id').primaryKey().defaultRandom(),
  /** e.g. "ZAKAT:HELD:<causeId>", "OPERATING:SCHOLAR_PAYABLE:<scholarId>" */
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  type: accountType('type').notNull(),
  fund: fund('fund').notNull(),
  createdAt: timestamps.createdAt,
});

export const journalEntries = pgTable(
  'journal_entries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    description: text('description').notNull(),
    /** What caused the entry, e.g. "booking:<id>", "donation:<id>". */
    reference: text('reference').notNull(),
    /** Set on a reversal: the entry it reverses. */
    reversesId: uuid('reverses_id').unique(),
    createdAt: timestamps.createdAt,
  },
  (t) => [index('journal_reference_idx').on(t.reference)],
);

export const journalLines = pgTable(
  'journal_lines',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    entryId: uuid('entry_id')
      .notNull()
      .references(() => journalEntries.id),
    accountId: uuid('account_id')
      .notNull()
      .references(() => ledgerAccounts.id),
    debitPaise: bigint('debit_paise', { mode: 'number' }).notNull().default(0),
    creditPaise: bigint('credit_paise', { mode: 'number' }).notNull().default(0),
  },
  (t) => [index('journal_line_account_idx').on(t.accountId)],
);

// ---------- Giving ----------

export const causes = pgTable('causes', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  description: text('description'),
  /** Funds this cause may receive, as approved by the Shariah board. */
  allowedFunds: fund('allowed_funds').array().notNull(),
  has80G: boolean('has_80g').notNull().default(false),
  hasFcra: boolean('has_fcra').notNull().default(false),
  approvedBy: uuid('approved_by'),
  active: boolean('active').notNull().default(true),
  createdAt: timestamps.createdAt,
});

export const donations = pgTable(
  'donations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    donorId: uuid('donor_id')
      .notNull()
      .references(() => users.id),
    causeId: uuid('cause_id')
      .notNull()
      .references(() => causes.id),
    fund: fund('fund').notNull(),
    amountPaise: integer('amount_paise').notNull(),
    status: donationStatus('status').notNull().default('AWAITING_PAYMENT'),
    /** Zakat rules version used for the calculation, if any. */
    rulesVersion: text('rules_version'),
    ...timestamps,
  },
  (t) => [index('donation_cause_idx').on(t.causeId, t.fund, t.status)],
);
