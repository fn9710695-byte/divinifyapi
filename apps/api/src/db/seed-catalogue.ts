/**
 * Seeds the shop catalogue and Quran classes. Safe to run more than once:
 * stores are matched by address and listings by title, and existing ones are
 * left alone. Run with `pnpm db:seed:catalogue`.
 *
 * The product and class data lives in packages/shared/src/starter-catalogue.ts.
 */
import { STARTER_CLASSES as CLASSES, STARTER_PRODUCTS as PRODUCTS } from '@divinifyy/shared';
import { and, eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';

const SELLERS = {
  store: {
    phone: '+910000000010',
    displayName: 'Divinifyy Essentials',
    roles: ['TEACHER'] as const,
    gender: 'MALE' as const,
    city: 'Bengaluru',
    languages: ['en', 'hi', 'ur'],
    bio: 'Official Divinifyy store for prayer essentials, gifts and modest wear.',
    slug: 'divinifyy-essentials',
    storeName: 'Divinifyy Essentials',
    tagline: 'Prayer essentials, gifts and modest wear',
  },
  maryam: {
    phone: '+910000000011',
    displayName: 'Ustadha Maryam',
    roles: ['ALIMAH', 'TEACHER'] as const,
    gender: 'FEMALE' as const,
    city: 'Hyderabad',
    languages: ['ur', 'en', 'te'],
    bio: 'Alimah and tajweed teacher. Classes for sisters and young girls.',
    slug: 'ustadha-maryam',
    storeName: 'Ustadha Maryam Quran Classes',
    tagline: 'Tajweed and Seerah for sisters and girls',
  },
  rahman: {
    phone: '+910000000012',
    displayName: 'Hafiz Abdul Rahman',
    roles: ['HAFIZ', 'QARI', 'TEACHER'] as const,
    gender: 'MALE' as const,
    city: 'Hyderabad',
    languages: ['ur', 'hi', 'en'],
    bio: 'Hafiz and qari with an ijazah in Hafs. Teaching children and adults for 12 years.',
    slug: 'hafiz-abdul-rahman',
    storeName: 'Hafiz Abdul Rahman Academy',
    tagline: 'Noorani Qaida, tajweed and hifz',
  },
  yusuf: {
    phone: '+910000000013',
    displayName: 'Ustadh Yusuf',
    roles: ['ALIM', 'TEACHER'] as const,
    gender: 'MALE' as const,
    city: 'Bengaluru',
    languages: ['en', 'ur', 'ar'],
    bio: 'Alim teaching Arabic, fiqh and Urdu to families in Bengaluru and online.',
    slug: 'ustadh-yusuf',
    storeName: 'Ustadh Yusuf Learning',
    tagline: 'Arabic, fiqh and Urdu for families',
  },
};

async function ensureSeller(db: ReturnType<typeof drizzle<typeof schema>>, key: keyof typeof SELLERS) {
  const s = SELLERS[key];
  const [existingStore] = await db.select().from(schema.storefronts).where(eq(schema.storefronts.slug, s.slug));
  if (existingStore) return existingStore.id;

  const [user] = await db
    .insert(schema.users)
    .values({ phone: s.phone, name: s.displayName, roles: ['CUSTOMER', 'SCHOLAR'], faith: 'ISLAM' })
    .onConflictDoUpdate({ target: schema.users.phone, set: { name: s.displayName } })
    .returning();
  const [scholar] = await db
    .insert(schema.scholars)
    .values({
      userId: user.id,
      displayName: s.displayName,
      faith: 'ISLAM',
      school: 'HANAFI',
      roles: [...s.roles],
      gender: s.gender,
      languages: s.languages,
      city: s.city,
      bio: s.bio,
      verificationStatus: 'APPROVED',
      verifiedAt: new Date(),
    })
    .onConflictDoNothing()
    .returning();
  const scholarId =
    scholar?.id ?? (await db.select().from(schema.scholars).where(eq(schema.scholars.userId, user.id)))[0].id;
  const [store] = await db
    .insert(schema.storefronts)
    .values({ scholarId, slug: s.slug, name: s.storeName, tagline: s.tagline, plan: key === 'store' ? 'INSTITUTION' : 'PRO' })
    .returning();
  return store.id;
}

async function ensureListing(
  db: ReturnType<typeof drizzle<typeof schema>>,
  storefrontId: string,
  values: Omit<typeof schema.listings.$inferInsert, 'storefrontId' | 'status'>,
) {
  const [exists] = await db
    .select({ id: schema.listings.id })
    .from(schema.listings)
    .where(and(eq(schema.listings.storefrontId, storefrontId), eq(schema.listings.title, values.title)));
  if (exists) return false;
  await db.insert(schema.listings).values({ ...values, storefrontId, status: 'LIVE' });
  return true;
}

/** Seed only if the shop has no listings at all (a brand-new database). */
export async function seedCatalogueIfEmpty(databaseUrl: string) {
  const pool = new Pool({ connectionString: databaseUrl });
  try {
    const db = drizzle(pool, { schema });
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.listings);
    if (n > 0) return 0;
  } finally {
    await pool.end();
  }
  return seedCatalogue(databaseUrl);
}

export async function seedCatalogue(databaseUrl: string) {
  const pool = new Pool({ connectionString: databaseUrl });
  const db = drizzle(pool, { schema });
  try {
    const storeId = await ensureSeller(db, 'store');
    const teacherStores = {
      maryam: await ensureSeller(db, 'maryam'),
      rahman: await ensureSeller(db, 'rahman'),
      yusuf: await ensureSeller(db, 'yusuf'),
    };

    let added = 0;
    for (const p of PRODUCTS) {
      const ok = await ensureListing(db, storeId, {
        type: p.digital ? 'DIGITAL' : 'PHYSICAL',
        title: p.title,
        description: p.description,
        pricePaise: p.rupees * 100,
        stock: p.digital ? null : p.stock ?? 50,
        category: p.category,
      });
      if (ok) added++;
    }
    for (const c of CLASSES) {
      const ok = await ensureListing(db, teacherStores[c.teacher], {
        type: 'CLASS',
        title: c.title,
        description: c.description,
        pricePaise: c.rupeesPerMonth * 100,
        durationMinutes: c.durationMinutes,
        stock: c.seats,
        classSchedule: { ...c.schedule, timeZone: 'Asia/Kolkata' },
      });
      if (ok) added++;
    }
    return added;
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  seedCatalogue(url)
    .then((n) => console.log(`Catalogue seeded: ${n} new listings`))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
