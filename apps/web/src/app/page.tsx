import Link from 'next/link';
import { PrayerBoard } from '@/components/PrayerBoard';
import { CITIES, cityOrDefault } from '@/lib/cities';
import { PrayerTimesResponse, api } from '@/lib/api';

export const revalidate = 3600;

function istDate(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
}

export default async function Home({ searchParams }: { searchParams: Promise<{ city?: string }> }) {
  const { city: cityParam } = await searchParams;
  const key = cityOrDefault(cityParam);
  const city = CITIES[key];
  const q = `lat=${city.lat}&lng=${city.lng}&method=KARACHI&school=HANAFI`;

  let today: PrayerTimesResponse | null = null;
  let tomorrow: PrayerTimesResponse | null = null;
  try {
    [today, tomorrow] = await Promise.all([
      api<PrayerTimesResponse>(`/prayer/times?${q}&date=${istDate()}`, { revalidate: 3600 }),
      api<PrayerTimesResponse>(`/prayer/times?${q}&date=${istDate(1)}`, { revalidate: 3600 }),
    ]);
  } catch {
    today = null;
  }

  return (
    <>
      <h1>Prayer times in {city.name}</h1>
      <p className="muted">
        {today ? `${today.hijri.text} · ${today.date}` : 'Prayer times are unavailable right now.'}
        {' · '}Karachi method, Hanafi Asr. Ramadan and Eid dates follow local moon sighting.
      </p>

      <div className="chips">
        {Object.entries(CITIES).map(([k, c]) => (
          <Link key={k} href={`/?city=${k}`} className={`chip ${k === key ? 'active' : ''}`}>
            {c.name}
          </Link>
        ))}
      </div>

      {today && (
        <>
          <PrayerBoard prayers={today.prayers} sunrise={today.sunrise} tomorrowFajr={tomorrow?.prayers[0]} />
          <p>
            <Link href={`/timetable?city=${key}`}>See this month&apos;s timetable →</Link>
          </p>
        </>
      )}

      <div className="grid">
        <Link href={`/scholars?city=${city.name}`} className="card">
          <strong>Book a verified imam or hafiz</strong>
          <p className="muted">Quran khwani, nikah, aqiqah, Quran classes and du&apos;a gatherings.</p>
        </Link>
        <Link href="/shop" className="card">
          <strong>Shop</strong>
          <p className="muted">Qurans, Islamic books, prayer mats, attar and gift hampers from verified sellers.</p>
        </Link>
        <Link href="/zakat" className="card">
          <strong>Calculate your Zakat</strong>
          <p className="muted">At today&apos;s nisab value, then give to verified causes.</p>
        </Link>
      </div>
    </>
  );
}
