import type { Metadata } from 'next';
import Link from 'next/link';
import { SCHOOLS } from '@divinifyy/shared';
import { ScholarSummary, api } from '@/lib/api';

export const metadata: Metadata = { title: 'Verified scholars' };
export const revalidate = 300;

const SCHOOL_LABELS: Record<string, string> = {
  HANAFI: 'Hanafi',
  SHAFII: "Shafi'i",
  MALIKI: 'Maliki',
  HANBALI: 'Hanbali',
  JAFARI: "Ja'fari",
  OTHER: 'Other',
};

export default async function Scholars({
  searchParams,
}: {
  searchParams: Promise<{ city?: string; school?: string }>;
}) {
  const { city, school } = await searchParams;
  const qs = new URLSearchParams({ faith: 'ISLAM' });
  if (city) qs.set('city', city);
  if (school) qs.set('school', school);

  let scholars: ScholarSummary[] = [];
  try {
    scholars = await api<ScholarSummary[]>(`/scholars?${qs}`, { revalidate: 300 });
  } catch {
    scholars = [];
  }

  return (
    <>
      <h1>Verified scholars{city ? ` in ${city}` : ''}</h1>
      <p className="muted">Every scholar's identity and credentials are checked before they appear here.</p>
      <div className="chips" style={{ margin: '12px 0 18px' }}>
        <Link href={`/scholars${city ? `?city=${city}` : ''}`} className={`chip ${!school ? 'active' : ''}`}>
          All schools
        </Link>
        {SCHOOLS.filter((s) => s !== 'OTHER').map((s) => (
          <Link
            key={s}
            href={`/scholars?school=${s}${city ? `&city=${city}` : ''}`}
            className={`chip ${school === s ? 'active' : ''}`}
          >
            {SCHOOL_LABELS[s]}
          </Link>
        ))}
      </div>
      {scholars.length === 0 ? (
        <p className="muted">No scholars match yet. Try another city or school.</p>
      ) : (
        <div className="grid">
          {scholars.map((s) => (
            <div key={s.id} className="card">
              <strong>{s.displayName}</strong> <span className="badge">Verified</span>
              <p className="muted">
                {s.roles.map((r) => r.toLowerCase()).join(', ')} · {s.school ? SCHOOL_LABELS[s.school] : ''} · {s.city}
              </p>
              <p className="muted">Languages: {s.languages.join(', ')}</p>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
