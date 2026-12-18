import type { Metadata } from 'next';
import Link from 'next/link';
import { CLASS_SUBJECTS, ClassSchedule, SUBJECT_LABELS, WEEKDAYS, formatINR, scheduleText } from '@divinifyy/shared';
import { AddToCartButton } from '@/components/AddToCartButton';
import { ProductListing, api } from '@/lib/api';
import { FALLBACK_CLASSES, liveOrFallback } from '@/lib/fallback';

export const metadata: Metadata = { title: 'Quran classes and timings' };
export const revalidate = 120;

const AUDIENCES = [
  ['', 'Everyone'],
  ['KIDS', 'Children'],
  ['SISTERS', 'Sisters'],
  ['BROTHERS', 'Brothers'],
] as const;

type ClassListing = ProductListing & { classSchedule: ClassSchedule };

export default async function Classes({
  searchParams,
}: {
  searchParams: Promise<{ subject?: string; audience?: string; mode?: string }>;
}) {
  const { subject, audience, mode } = await searchParams;
  let live: ProductListing[] | null = null;
  try {
    live = await api<ProductListing[]>('/listings?types=CLASS', { revalidate: 120 });
  } catch {
    live = null;
  }
  const { items, preview } = liveOrFallback(live, FALLBACK_CLASSES);
  const all = items.filter((c): c is ClassListing => !!c.classSchedule);
  const classes = all.filter(
    (c) =>
      (!subject || c.classSchedule.subject === subject) &&
      (!audience || c.classSchedule.audience === audience) &&
      (!mode || c.classSchedule.mode === mode),
  );

  const today = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' })).getDay();
  const link = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const merged = { subject, audience, mode, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    return `/classes${p.size ? `?${p}` : ''}`;
  };
  // Monday-first week
  const order = [1, 2, 3, 4, 5, 6, 0];

  return (
    <>
      <div className="eyebrow">Learn with verified teachers</div>
      <h1>Quran classes and timings</h1>
      <p className="muted">
        Noorani Qaida, tajweed, hifz, Arabic and more, online or in person. All times are India time. Classes for
        sisters and girls are taught by female teachers.
      </p>

      <div className="chips" style={{ margin: '14px 0 8px' }}>
        <Link href={link({ subject: undefined })} className={`chip ${!subject ? 'active' : ''}`}>All subjects</Link>
        {CLASS_SUBJECTS.filter((s) => all.some((c) => c.classSchedule.subject === s)).map((s) => (
          <Link key={s} href={link({ subject: s })} className={`chip ${subject === s ? 'active' : ''}`}>
            {SUBJECT_LABELS[s]}
          </Link>
        ))}
      </div>
      <div className="chips" style={{ marginBottom: 20 }}>
        {AUDIENCES.map(([k, label]) => (
          <Link key={k} href={link({ audience: k || undefined })} className={`chip ${(audience ?? '') === k ? 'active' : ''}`}>
            {label}
          </Link>
        ))}
        <Link href={link({ mode: mode === 'ONLINE' ? undefined : 'ONLINE' })} className={`chip ${mode === 'ONLINE' ? 'active' : ''}`}>Online</Link>
        <Link href={link({ mode: mode === 'IN_PERSON' ? undefined : 'IN_PERSON' })} className={`chip ${mode === 'IN_PERSON' ? 'active' : ''}`}>In person</Link>
      </div>

      {preview && <p className="notice">Enrolment opens soon. Here are the classes and timings we are launching with.</p>}
      <h2 style={{ marginTop: 8 }}>This week</h2>
      <div className="week">
        {order.map((d) => {
          const slots = classes
            .filter((c) => c.classSchedule.days.includes(d))
            .sort((a, b) => a.classSchedule.startTime.localeCompare(b.classSchedule.startTime));
          return (
            <div key={d} className={`day-col ${d === today ? 'today' : ''}`}>
              <h4>{WEEKDAYS[d]}{d === today ? ' · today' : ''}</h4>
              {slots.length === 0 && <span className="muted" style={{ fontSize: 13 }}>No classes</span>}
              {slots.map((c) => (
                <Link
                  key={c.id}
                  href={`/shop/${c.id}`}
                  className={`slot ${c.classSchedule.audience === 'SISTERS' ? 'sisters' : c.classSchedule.audience === 'KIDS' ? 'kids' : ''}`}
                >
                  <strong>{c.classSchedule.startTime}</strong>
                  {SUBJECT_LABELS[c.classSchedule.subject]}
                  <br />
                  <span className="muted">{c.teacher?.name}</span>
                </Link>
              ))}
            </div>
          );
        })}
      </div>

      <h2>All classes</h2>
      {classes.length === 0 ? (
        <p className="muted">No classes match these filters.</p>
      ) : (
        <div className="grid">
          {classes.map((c) => {
            const s = c.classSchedule;
            return (
              <div key={c.id} className="card class-card tilt">
                <span className="badge gold">{scheduleText(s, c.durationMinutes)}</span>
                <h3 style={{ margin: '10px 0 4px' }}>
                  <Link href={`/shop/${c.id}`} style={{ color: 'inherit', textDecoration: 'none' }}>{c.title}</Link>
                </h3>
                <p className="muted" style={{ margin: '0 0 8px' }}>
                  {c.teacher?.name}
                  {c.teacher?.city ? ` · ${c.teacher.city}` : ''}
                </p>
                <div className="meta">
                  <span className="badge">{s.mode === 'ONLINE' ? 'Online' : 'In person'}</span>
                  <span className="badge">{s.teacherGender === 'FEMALE' ? 'Female teacher' : 'Male teacher'}</span>
                  {c.stock !== null && <span className="badge">{c.stock} seats left</span>}
                </div>
                <div className="row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 14 }}>
                  <span className="price">
                    {formatINR(c.pricePaise)}
                    <span className="muted" style={{ fontSize: 13, fontWeight: 400 }}> / month</span>
                  </span>
                  {preview ? (
                    <span className="badge gold">Coming soon</span>
                  ) : c.stock === 0 ? (
                    <span className="muted">Full</span>
                  ) : (
                    <AddToCartButton
                      label="Enrol"
                      line={{ listingId: c.id, title: c.title, pricePaise: c.pricePaise, storeName: c.store.name, type: 'CLASS' }}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
