/**
 * Local development seed: an admin, a Shariah board member, an approved imam
 * with a storefront and listings, and two causes. Run with `pnpm db:seed`.
 */
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';

async function seed() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool, { schema });

  const [admin] = await db
    .insert(schema.users)
    .values({ phone: '+910000000001', name: 'Admin', roles: ['CUSTOMER', 'ADMIN'] })
    .onConflictDoNothing()
    .returning();
  const [board] = await db
    .insert(schema.users)
    .values({ phone: '+910000000002', name: 'Shariah Board', roles: ['CUSTOMER', 'SHARIAH_BOARD'] })
    .onConflictDoNothing()
    .returning();
  const [imamUser] = await db
    .insert(schema.users)
    .values({
      phone: '+910000000003',
      name: 'Mufti Ahmed',
      roles: ['CUSTOMER', 'SCHOLAR'],
      faith: 'ISLAM',
      school: 'HANAFI',
    })
    .onConflictDoNothing()
    .returning();

  if (!admin || !board || !imamUser) {
    console.log('Seed data already present');
    await pool.end();
    return;
  }

  const [imam] = await db
    .insert(schema.scholars)
    .values({
      userId: imamUser.id,
      displayName: 'Mufti Ahmed',
      faith: 'ISLAM',
      school: 'HANAFI',
      roles: ['MUFTI', 'IMAM'],
      gender: 'MALE',
      languages: ['ur', 'hi', 'en'],
      city: 'Hyderabad',
      latitude: 17.385,
      longitude: 78.4867,
      homeVisitsAllowed: true,
      policeVerified: true,
      verificationStatus: 'APPROVED',
      verifiedAt: new Date(),
      bio: 'Imam and mufti serving families in Hyderabad.',
    })
    .returning();

  const [store] = await db
    .insert(schema.storefronts)
    .values({
      scholarId: imam.id,
      slug: 'mufti-ahmed-hyderabad',
      name: 'Mufti Ahmed',
      tagline: 'Nikah, Quran khwani and Islamic guidance',
      plan: 'PRO',
    })
    .returning();

  await db.insert(schema.listings).values([
    {
      storefrontId: store.id,
      type: 'SERVICE',
      title: 'Quran khwani at your home',
      pricePaise: 250_000,
      durationMinutes: 120,
      status: 'LIVE',
    },
    {
      storefrontId: store.id,
      type: 'SERVICE',
      title: 'Nikah ceremony with nikahnama',
      pricePaise: 1_100_000,
      durationMinutes: 90,
      status: 'LIVE',
    },
    {
      storefrontId: store.id,
      type: 'CONSULTATION',
      title: 'Ask a mufti (30-minute video call)',
      pricePaise: 50_000,
      durationMinutes: 30,
      status: 'LIVE',
    },
    {
      storefrontId: store.id,
      type: 'PHYSICAL',
      title: 'Ramadan gift hamper',
      pricePaise: 149_900,
      stock: 100,
      status: 'LIVE',
    },
  ]);

  await db.insert(schema.causes).values([
    {
      name: 'Hyderabad community food bank',
      allowedFunds: ['ZAKAT', 'SADAQAH', 'FITRAH'],
      has80G: true,
      approvedBy: board.id,
    },
    { name: 'Masjid renovation fund', allowedFunds: ['SADAQAH', 'LILLAH'], approvedBy: board.id },
  ]);

  console.log('Seeded: admin +910000000001, board +910000000002, imam +910000000003');
  await pool.end();
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
