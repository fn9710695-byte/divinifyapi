import Link from 'next/link';
import { PRODUCT_CATEGORIES, formatINR, scheduleText, artFor } from '@divinifyy/shared';
import { ArtTags } from '@/components/ArtTags';
import { MasjidCard } from '@/components/MasjidCard';
import { PrayerBoard } from '@/components/PrayerBoard';
import { MASJIDS } from '@/lib/masjids';
import { NextPrayerChip } from '@/components/NextPrayerChip';
import { HeroScene } from '@/components/three/HeroScene';
import { ProductArt } from '@/components/three/ProductArt';
import { CITIES, cityOrDefault } from '@/lib/cities';
import { PrayerTimesResponse, ProductListing, api } from '@/lib/api';
import { FALLBACK_CLASSES, FALLBACK_PRODUCTS, liveOrFallback } from '@/lib/fallback';

export const revalidate = 600;

function istDate(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
}

async function safe<T>(p: Promise<T>, fallback: T): Promise<T> {
  try {
    return await p;
  } catch {
    return fallback;
  }
}

export default async function Home({ searchParams }: { searchParams: Promise<{ city?: string }> }) {
  const { city: cityParam } = await searchParams;
  const key = cityOrDefault(cityParam);
  const city = CITIES[key];
  const q = `lat=${city.lat}&lng=${city.lng}&method=KARACHI&school=HANAFI`;

  const [today, tomorrow, liveProducts, liveClasses] = await Promise.all([
    safe(api<PrayerTimesResponse>(`/prayer/times?${q}&date=${istDate()}`, { revalidate: 3600 }), null),
    safe(api<PrayerTimesResponse>(`/prayer/times?${q}&date=${istDate(1)}`, { revalidate: 3600 }), null),
    safe(api<ProductListing[]>('/listings', { revalidate: 300 }), null),
    safe(api<ProductListing[]>('/listings?types=CLASS', { revalidate: 300 }), null),
  ]);
  const products = liveOrFallback(liveProducts, FALLBACK_PRODUCTS).items;
  const classes = liveOrFallback(liveClasses, FALLBACK_CLASSES).items;

  return (
    <>
      <section className="hero">
        <HeroScene />
        <div className="hero-inner">
          <div className="eyebrow">Prayer · Learning · Giving</div>
          <h1>Everything for your deen, in one calm place</h1>
          <p className="lead">
            Accurate prayer times, Quran classes with verified teachers, trusted imams and hafiz for your family, and
            Islamic essentials delivered across India.
          </p>
          {today && <NextPrayerChip prayers={today.prayers} tomorrowFajr={tomorrow?.prayers[0]} city={city.name} />}
          <div className="ctas">
            <Link className="btn" href="/classes">Find a Quran class</Link>
            <Link className="btn outline" href="/shop">Shop essentials</Link>
          </div>
        </div>
      </section>

      <section className="prayer-section">
        <div className="section-head">
          <h2 style={{ marginTop: 0 }}>Prayer times in {city.name}</h2>
          <Link href={`/timetable?city=${key}`}>Monthly timetable →</Link>
        </div>
        <p className="muted">
          {today ? `${today.hijri.text} · ${today.date}` : 'Prayer times are unavailable right now.'} · Karachi method,
          Hanafi Asr. Ramadan and Eid dates follow local moon sighting.
        </p>
        <div className="chips">
          {Object.entries(CITIES).map(([k, c]) => (
            <Link key={k} href={`/?city=${k}`} className={`chip ${k === key ? 'active' : ''}`}>
              {c.name}
            </Link>
          ))}
        </div>
        {today && <PrayerBoard prayers={today.prayers} sunrise={today.sunrise} tomorrowFajr={tomorrow?.prayers[0]} />}
      </section>

      <section>
        <div className="section-head">
          <h2>Masjids in Bengaluru</h2>
          <Link href="/masjids">All masjids →</Link>
        </div>
        <div className="grid masjid-grid">
          {MASJIDS.map((m) => (
            <MasjidCard key={m.slug} masjid={m} />
          ))}
        </div>
      </section>

      {classes.length > 0 && (
        <section>
          <div className="section-head">
            <h2>Quran classes this week</h2>
            <Link href="/classes">All classes and timings →</Link>
          </div>
          <div className="grid">
            {classes.slice(0, 3).map((c) => (
              <Link key={c.id} href={`/shop/${c.id}`} className="card tilt">
                <span className="badge gold">{c.classSchedule ? scheduleText(c.classSchedule, c.durationMinutes) : 'Class'}</span>
                <h3 style={{ margin: '10px 0 4px' }}>{c.title}</h3>
                <p className="muted" style={{ margin: 0 }}>
                  {c.teacher?.name} · {c.classSchedule?.mode === 'ONLINE' ? 'Online' : 'In person'}
                </p>
                <p className="price" style={{ marginBottom: 0 }}>{formatINR(c.pricePaise)} <span className="muted" style={{ fontSize: 14, fontWeight: 400 }}>/ month</span></p>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section>
        <div className="section-head">
          <h2>Shop by category</h2>
          <Link href="/shop">See everything →</Link>
        </div>
        <div className="category-grid">
          {PRODUCT_CATEGORIES.map((c) => (
            <Link key={c.key} href={`/shop?category=${c.key}`} className="card category-tile tilt">
              <ProductArt art={c.art} />
              <div className="label">{c.label}</div>
            </Link>
          ))}
        </div>
      </section>

      {products.length > 0 && (
        <section>
          <div className="section-head">
            <h2>New in the shop</h2>
            <Link href="/shop">Shop all →</Link>
          </div>
          <div className="grid">
            {products
              .filter((p, i, all) => all.findIndex((x) => x.category === p.category) === i)
              .slice(0, 8)
              .map((p) => (
              <Link key={p.id} href={`/shop/${p.id}`} className="card product tilt">
                <div className="art-wrap">
                  <ProductArt art={artFor(p.category, p.type)} title={p.title} />
                  <ArtTags pricePaise={p.pricePaise} stock={p.stock} type={p.type} category={p.category} title={`${p.title} ${p.description ?? ''}`} />
                </div>
                <div className="body">
                  <h3>{p.title}</h3>
                  <span className="muted" style={{ fontSize: 13 }}>{p.store.name}</span>
                  <div className="row"><span className="price">{formatINR(p.pricePaise)}</span></div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2>Also on Divinifyy</h2>
        <div className="grid">
          <Link href="/scholars" className="card tilt">
            <strong>Book a verified imam or hafiz</strong>
            <p className="muted">Quran khwani, nikah, aqiqah and du&apos;a gatherings at home or a venue.</p>
          </Link>
          <Link href="/zakat" className="card tilt">
            <strong>Calculate your Zakat</strong>
            <p className="muted">At today&apos;s nisab value, then give to causes approved by our Shariah board.</p>
          </Link>
          <Link href="/dashboard" className="card tilt">
            <strong>Teach or sell on Divinifyy</strong>
            <p className="muted">Open your own store for classes, services and products.</p>
          </Link>
        </div>
      </section>
    </>
  );
}
