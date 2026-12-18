/**
 * Seeds the shop catalogue and Quran classes. Safe to run more than once:
 * stores are matched by address and listings by title, and existing ones are
 * left alone. Run with `pnpm db:seed:catalogue`.
 *
 * Prices are indicative launch prices in rupees, based on what Indian Islamic
 * retailers listed in December 2026. Sellers set and change their own prices.
 */
import { ClassSchedule, ProductCategory } from '@divinifyy/shared';
import { and, eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';

type Product = {
  category: ProductCategory;
  title: string;
  description: string;
  rupees: number;
  stock?: number;
  digital?: boolean;
};

export const PRODUCTS: Product[] = [
  // Qurans & gift sets
  { category: 'QURANS_GIFT_SETS', title: 'Holy Quran, standard edition (15 lines)', description: 'Clear Indo-Pak script, hard cover, everyday reading size.', rupees: 340, stock: 200 },
  { category: 'QURANS_GIFT_SETS', title: 'Velvet cover Quran', description: 'Soft velvet cover with gilt-edged pages. Comes in a gift sleeve.', rupees: 749, stock: 80 },
  { category: 'QURANS_GIFT_SETS', title: 'Bridal Quran gift set', description: 'Embroidered velvet Quran, matching tasbih and prayer mat in a keepsake box. A popular nikah gift.', rupees: 1899, stock: 30 },
  { category: 'QURANS_GIFT_SETS', title: 'Quran with English translation', description: 'Arabic text with side-by-side English meanings and short notes.', rupees: 699, stock: 60 },
  // Rehal & boxes
  { category: 'REHAL_STANDS', title: 'Foldable wooden Rehal stand', description: 'Hand-carved sheesham wood, folds flat. Holds the Quran at a comfortable reading angle.', rupees: 299, stock: 120 },
  { category: 'REHAL_STANDS', title: 'Wooden Quran box with carved lid', description: 'Polished wooden box with geometric carving and velvet lining. Fits a standard Quran.', rupees: 2199, stock: 25 },
  // Prayer mats
  { category: 'PRAYER_MATS', title: 'Padded velvet prayer mat', description: 'Thick foam-padded musallah with a mihrab design. Kind on knees.', rupees: 799, stock: 90 },
  { category: 'PRAYER_MATS', title: 'Classic woven prayer mat', description: 'Lightweight woven janamaz for daily salah at home or the masjid.', rupees: 449, stock: 150 },
  { category: 'PRAYER_MATS', title: 'Travel prayer mat with compass', description: 'Folds into a pouch with a Qibla compass. Ideal for work and travel.', rupees: 349, stock: 140 },
  { category: 'PRAYER_MATS', title: "Children's prayer mat", description: 'Small, soft mat in bright colours to encourage little ones to pray.', rupees: 299, stock: 100 },
  // Tasbih
  { category: 'TASBIH', title: 'Wooden tasbih, 99 beads', description: 'Smooth wooden beads with a tassel, for dhikr after salah.', rupees: 149, stock: 300 },
  { category: 'TASBIH', title: 'Crystal tasbih, 33 beads', description: 'Faceted glass beads that catch the light, in a small gift pouch.', rupees: 399, stock: 120 },
  { category: 'TASBIH', title: 'Digital tasbih ring counter', description: 'Finger-ring counter with reset button and long battery life.', rupees: 249, stock: 200 },
  // Caps
  { category: 'CAPS', title: 'Cotton namaz cap', description: 'Breathable knitted cotton cap. White, one size fits most.', rupees: 95, stock: 400 },
  { category: 'CAPS', title: 'Embroidered kufi cap', description: 'Stiff kufi with fine thread embroidery, for Jumu\u2019ah and Eid.', rupees: 199, stock: 200 },
  // Audio & study
  { category: 'AUDIO_STUDY', title: 'Portable Quran speaker', description: 'Full Quran recitation by several qaris, translations and duas. Rechargeable, with remote.', rupees: 1890, stock: 40 },
  { category: 'AUDIO_STUDY', title: 'Quran lamp speaker', description: 'Night lamp with colour modes that plays Quran recitation and azan.', rupees: 2499, stock: 35 },
  { category: 'AUDIO_STUDY', title: 'Digital Quran read pen', description: 'Touch any verse to hear it recited, with word-by-word translation. Comes with a Quran.', rupees: 4500, stock: 20 },
  // Women's wear
  { category: 'WOMENS_WEAR', title: 'Everyday abaya, black nida', description: 'Flowing nida fabric with a front zip and pockets. Sizes 52–60.', rupees: 1999, stock: 60 },
  { category: 'WOMENS_WEAR', title: 'Two-piece jilbab, khimar and skirt', description: 'Knee-length khimar with matching skirt, soft crepe. Off-white or black.', rupees: 1699, stock: 40 },
  { category: 'WOMENS_WEAR', title: 'Premium jersey hijab', description: 'Stretchy, breathable jersey that stays in place without pins.', rupees: 349, stock: 200 },
  { category: 'WOMENS_WEAR', title: 'Embroidered kaftan', description: 'Relaxed-fit kaftan with hand embroidery at the neck. For Eid and gatherings.', rupees: 2299, stock: 30 },
  // Men's wear
  { category: 'MENS_WEAR', title: 'Classic white thobe', description: 'Long-sleeve thobe in breathable poly-cotton. Sizes 50–60.', rupees: 1499, stock: 70 },
  { category: 'MENS_WEAR', title: 'Cotton kurta pyjama set', description: 'Straight-cut kurta with matching pyjama, ideal for Jumu\u2019ah.', rupees: 999, stock: 80 },
  // Fragrance & care
  { category: 'FRAGRANCE_CARE', title: 'Oud attar, 6 ml', description: 'Alcohol-free oud attar in a roll-on bottle. Long-lasting.', rupees: 299, stock: 250 },
  { category: 'FRAGRANCE_CARE', title: 'Bakhoor with burner', description: 'Fragrant bakhoor chips with a small ceramic burner.', rupees: 399, stock: 90 },
  { category: 'FRAGRANCE_CARE', title: 'Miswak, natural (pack of 3)', description: 'Vacuum-packed natural siwak sticks, a Sunnah for oral care.', rupees: 120, stock: 500 },
  { category: 'FRAGRANCE_CARE', title: 'Natural black seed soap', description: 'Handmade soap with black seed and olive oil. Gentle on skin.', rupees: 180, stock: 200 },
  // Home décor
  { category: 'HOME_DECOR', title: 'Ayatul Kursi metal wall art', description: 'Laser-cut metal calligraphy in a matte gold finish, 60 cm wide.', rupees: 2499, stock: 25 },
  { category: 'HOME_DECOR', title: 'Bismillah framed calligraphy', description: 'Framed calligraphy print on textured paper, ready to hang.', rupees: 1299, stock: 40 },
  // Azan clocks
  { category: 'AZAN_CLOCKS', title: 'Azan wall clock', description: 'Plays the azan at each prayer time for your city, with Hijri date and temperature.', rupees: 6450, stock: 15 },
  { category: 'AZAN_CLOCKS', title: 'Azan table clock with Quran player', description: 'Desk clock with automatic azan, Quran recitation and alarm.', rupees: 7500, stock: 12 },
  { category: 'AZAN_CLOCKS', title: 'Prayer-time smart watch', description: 'Vibrates at prayer times, shows the Qibla and counts tasbih.', rupees: 2999, stock: 30 },
  // Dates & foods
  { category: 'DATES_FOODS', title: 'Ajwa dates, 500 g', description: 'Premium Ajwa dates from Madinah, soft and rich.', rupees: 800, stock: 120 },
  { category: 'DATES_FOODS', title: 'Medjool dates, 500 g', description: 'Large, caramel-sweet Medjool dates.', rupees: 650, stock: 120 },
  { category: 'DATES_FOODS', title: 'Mabroom dates, 500 g', description: 'Slender, chewy Mabroom dates. Great for iftar.', rupees: 550, stock: 120 },
  { category: 'DATES_FOODS', title: 'Safawi dates, 500 g', description: 'Dark, soft Safawi dates from Madinah.', rupees: 450, stock: 150 },
  { category: 'DATES_FOODS', title: 'Talbina (barley) mix, 250 g', description: 'Ready-to-cook barley mix with honey and dates, a Sunnah food.', rupees: 190, stock: 100 },
  // Hampers
  { category: 'HAMPERS', title: 'Nikah gift hamper', description: 'Quran, two prayer mats, tasbih pair, attar and dates in a decorated box.', rupees: 2499, stock: 25 },
  { category: 'HAMPERS', title: 'Aqiqah favour box (set of 10)', description: 'Small boxes of dates and sweets with a thank-you card.', rupees: 1299, stock: 40 },
  { category: 'HAMPERS', title: 'Ramadan gift hamper', description: 'Dates, attar, tasbih and a Ramadan planner, gift-wrapped.', rupees: 1499, stock: 100 },
  { category: 'HAMPERS', title: 'Hajj & Umrah gift box', description: 'Travel prayer mat, tasbih, miswak, ihram belt and a dua booklet.', rupees: 1999, stock: 30 },
];

type Class = {
  teacher: 'maryam' | 'rahman' | 'yusuf';
  title: string;
  description: string;
  rupeesPerMonth: number;
  durationMinutes: number;
  seats: number;
  schedule: Omit<ClassSchedule, 'timeZone'>;
};

export const CLASSES: Class[] = [
  { teacher: 'rahman', title: 'Noorani Qaida for kids (ages 5–9)', description: 'Learn Arabic letters and joining step by step, then move to the Quran. Parents can watch.', rupeesPerMonth: 1200, durationMinutes: 30, seats: 10, schedule: { subject: 'NOORANI_QAIDA', days: [1, 2, 3, 4, 5], startTime: '17:00', level: 'KIDS', mode: 'ONLINE', teacherGender: 'MALE', audience: 'KIDS' } },
  { teacher: 'rahman', title: 'Hifz programme after Fajr', description: 'Daily memorisation with revision (sabaq, sabqi, manzil). Assessment before joining.', rupeesPerMonth: 2500, durationMinutes: 60, seats: 8, schedule: { subject: 'HIFZ', days: [0, 1, 2, 3, 4, 5, 6], startTime: '05:45', level: 'INTERMEDIATE', mode: 'IN_PERSON', teacherGender: 'MALE', audience: 'BROTHERS' } },
  { teacher: 'rahman', title: 'Quran with tajweed for adults', description: 'Correct your recitation: makharij, sifat and the rules of noon and meem.', rupeesPerMonth: 1500, durationMinutes: 45, seats: 12, schedule: { subject: 'TAJWEED', days: [6, 0], startTime: '08:00', level: 'BEGINNER', mode: 'ONLINE', teacherGender: 'MALE', audience: 'BROTHERS' } },
  { teacher: 'maryam', title: "Sisters' tajweed circle", description: 'A friendly online class for women, taught by a female teacher. Cameras optional.', rupeesPerMonth: 1300, durationMinutes: 45, seats: 15, schedule: { subject: 'TAJWEED', days: [1, 3, 5], startTime: '11:00', level: 'BEGINNER', mode: 'ONLINE', teacherGender: 'FEMALE', audience: 'SISTERS' } },
  { teacher: 'maryam', title: 'Noorani Qaida for girls (ages 6–10)', description: 'Gentle one-to-one style teaching in small groups, taught by a female teacher.', rupeesPerMonth: 1200, durationMinutes: 30, seats: 8, schedule: { subject: 'NOORANI_QAIDA', days: [2, 4, 6], startTime: '16:30', level: 'KIDS', mode: 'ONLINE', teacherGender: 'FEMALE', audience: 'KIDS' } },
  { teacher: 'maryam', title: 'Seerah for sisters', description: 'The life of the Prophet \uFDFA, one chapter a week, with discussion.', rupeesPerMonth: 600, durationMinutes: 60, seats: 25, schedule: { subject: 'SEERAH', days: [0], startTime: '15:00', level: 'BEGINNER', mode: 'ONLINE', teacherGender: 'FEMALE', audience: 'SISTERS' } },
  { teacher: 'yusuf', title: 'Arabic for beginners', description: 'Read and understand simple Arabic, with Quranic vocabulary from day one.', rupeesPerMonth: 1800, durationMinutes: 60, seats: 15, schedule: { subject: 'ARABIC', days: [2, 4], startTime: '19:30', level: 'BEGINNER', mode: 'ONLINE', teacherGender: 'MALE', audience: 'ALL' } },
  { teacher: 'yusuf', title: 'Basic fiqh of salah and wudu', description: 'How to pray and make wudu correctly, with practical demonstrations.', rupeesPerMonth: 800, durationMinutes: 60, seats: 30, schedule: { subject: 'FIQH', days: [0], startTime: '10:00', level: 'BEGINNER', mode: 'IN_PERSON', teacherGender: 'MALE', audience: 'ALL' } },
  { teacher: 'yusuf', title: 'Urdu reading for children', description: 'Read Urdu fluently, so children can enjoy Islamic books and poetry.', rupeesPerMonth: 900, durationMinutes: 45, seats: 12, schedule: { subject: 'URDU', days: [6], startTime: '11:00', level: 'KIDS', mode: 'ONLINE', teacherGender: 'MALE', audience: 'KIDS' } },
];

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
