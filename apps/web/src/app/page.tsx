import Link from 'next/link';
import { CITIES, cityOrDefault } from '@/lib/cities';
import { PrayerTimesResponse, api } from '@/lib/api';

export const revalidate = 3600;

export default async function Home({ searchParams }: { searchParams: Promise<{ city?: string }> }) {
  const { city: cityParam } = await searchParams;
  const key = cityOrDefault(cityParam);
  const city = CITIES[key];

  let prayer: PrayerTimesResponse | null = null;
  try {
    prayer = await api<PrayerTimesResponse>(
      `/prayer/times?lat=${city.lat}&lng=${city.lng}&method=KARACHI&school=HANAFI`,
      { revalidate: 3600 },
    );
  } catch {
    prayer = null;
  }

  return (
    <>
      <h1>Prayer times in {city.name}</h1>
      <p className="muted">
        {prayer ? `${prayer.hijri.text} · ${prayer.date}` : 'Prayer times are unavailable right now.'}
        {' · '}Karachi method, Hanafi Asr. Ramadan and Eid dates follow local moon sighting.
      </p>

      <div className="chips">
        {Object.entries(CITIES).map(([k, c]) => (
          <Link key={k} href={`/?city=${k}`} className={`chip ${k === key ? 'active' : ''}`}>
            {c.name}
          </Link>
        ))}
      </div>

      {prayer && (
        <div className="prayer-grid">
          {Object.entries(prayer.times).map(([name, time]) => (
            <div key={name} className="prayer">
              <div className="name">{name}</div>
              <div className="time">{time}</div>
            </div>
          ))}
        </div>
      )}

      <div className="grid">
        <Link href={`/scholars?city=${city.name}`} className="card">
          <strong>Book a verified imam</strong>
          <p className="muted">Quran khwani, nikah, aqiqah and du&apos;a gatherings at home or a venue.</p>
        </Link>
        <Link href="/zakat" className="card">
          <strong>Calculate your Zakat</strong>
          <p className="muted">At today&apos;s nisab value, then give to verified causes.</p>
        </Link>
      </div>
    </>
  );
}
