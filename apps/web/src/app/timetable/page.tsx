import type { Metadata } from 'next';
import Link from 'next/link';
import { CITIES, cityOrDefault } from '@/lib/cities';
import { api } from '@/lib/api';

export const metadata: Metadata = { title: 'Monthly prayer timetable' };
export const revalidate = 86400;

interface MonthResponse {
  month: string;
  days: { date: string; hijri: string; sunrise: string; fajr: string; dhuhr: string; asr: string; maghrib: string; isha: string }[];
}

function shiftMonth(month: string, by: number) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export default async function Timetable({
  searchParams,
}: {
  searchParams: Promise<{ city?: string; month?: string }>;
}) {
  const { city: cityParam, month: monthParam } = await searchParams;
  const key = cityOrDefault(cityParam);
  const city = CITIES[key];
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  const month = monthParam && /^\d{4}-(0[1-9]|1[0-2])$/.test(monthParam) ? monthParam : today.slice(0, 7);
  const label = new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

  let data: MonthResponse | null = null;
  try {
    data = await api<MonthResponse>(
      `/prayer/month?lat=${city.lat}&lng=${city.lng}&month=${month}&method=KARACHI&school=HANAFI`,
      { revalidate: 86400 },
    );
  } catch {
    data = null;
  }

  return (
    <>
      <h1>
        {city.name} prayer timetable · {label}
      </h1>
      <div className="chips" style={{ margin: '12px 0' }}>
        <Link className="chip" href={`/timetable?city=${key}&month=${shiftMonth(month, -1)}`}>← Previous month</Link>
        <Link className="chip" href={`/timetable?city=${key}&month=${shiftMonth(month, 1)}`}>Next month →</Link>
        {Object.entries(CITIES).map(([k, c]) => (
          <Link key={k} href={`/timetable?city=${k}&month=${month}`} className={`chip ${k === key ? 'active' : ''}`}>
            {c.name}
          </Link>
        ))}
      </div>
      {!data ? (
        <p className="muted">The timetable is unavailable right now.</p>
      ) : (
        <div className="table-wrap">
          <table className="timetable">
            <thead>
              <tr>
                <th>Date</th>
                <th>Hijri</th>
                <th>Fajr</th>
                <th>Sunrise</th>
                <th>Dhuhr</th>
                <th>Asr</th>
                <th>Maghrib</th>
                <th>Isha</th>
              </tr>
            </thead>
            <tbody>
              {data.days.map((d) => (
                <tr key={d.date} className={d.date === today ? 'today' : ''}>
                  <td>{new Date(`${d.date}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', timeZone: 'UTC' })}</td>
                  <td className="muted">{d.hijri.replace(/ AH$/, '')}</td>
                  <td>{d.fajr}</td>
                  <td className="muted">{d.sunrise}</td>
                  <td>{d.dhuhr}</td>
                  <td>{d.asr}</td>
                  <td>{d.maghrib}</td>
                  <td>{d.isha}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="muted">Karachi method, Hanafi Asr. Hijri dates are calculated; Ramadan and Eid follow local moon sighting.</p>
    </>
  );
}
