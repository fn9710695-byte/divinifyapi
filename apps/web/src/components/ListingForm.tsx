'use client';

import { useState } from 'react';
import {
  CLASS_LEVELS,
  CLASS_SUBJECTS,
  ClassSchedule,
  PRODUCT_CATEGORIES,
  ProductCategory,
  SUBJECT_LABELS,
  WEEKDAYS,
  rupeesToPaise,
} from '@divinifyy/shared';

export interface ListingInput {
  type: 'SERVICE' | 'CONSULTATION' | 'CLASS' | 'DIGITAL' | 'PHYSICAL';
  title: string;
  description?: string;
  pricePaise: number;
  durationMinutes?: number;
  stock?: number;
  category?: ProductCategory;
  classSchedule?: ClassSchedule;
}

const TYPES: { value: ListingInput['type']; label: string }[] = [
  { value: 'PHYSICAL', label: 'Physical product (shipped)' },
  { value: 'DIGITAL', label: 'Digital product (download)' },
  { value: 'SERVICE', label: 'Service (home or venue visit)' },
  { value: 'CONSULTATION', label: 'Consultation (call or video)' },
  { value: 'CLASS', label: 'Class (e.g. Quran with tajweed)' },
];

/** Form for adding a product or service. Prices are entered in rupees. */
export function ListingForm({ title, onSubmit }: { title: string; onSubmit: (input: ListingInput) => Promise<void> }) {
  const empty = {
    type: 'PHYSICAL' as ListingInput['type'],
    title: '',
    description: '',
    price: '',
    duration: '60',
    stock: '10',
    category: 'PRAYER_MATS' as ProductCategory,
    subject: 'TAJWEED' as ClassSchedule['subject'],
    days: [1, 3, 5] as number[],
    startTime: '17:00',
    level: 'BEGINNER' as ClassSchedule['level'],
    mode: 'ONLINE' as ClassSchedule['mode'],
    teacherGender: 'MALE' as ClassSchedule['teacherGender'],
    audience: 'ALL' as ClassSchedule['audience'],
    seats: '12',
  };
  const [f, setF] = useState(empty);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const timed = f.type === 'SERVICE' || f.type === 'CONSULTATION' || f.type === 'CLASS';

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const price = Number(f.price);
    if (!price || price <= 0) return setError('Enter a price in rupees');
    if (f.type === 'CLASS' && !f.days.length) return setError('Pick at least one day');
    setBusy(true);
    try {
      await onSubmit({
        type: f.type,
        title: f.title.trim(),
        description: f.description.trim() || undefined,
        pricePaise: rupeesToPaise(price),
        ...(timed ? { durationMinutes: Number(f.duration) } : {}),
        ...(f.type === 'PHYSICAL' ? { stock: Number(f.stock), category: f.category } : {}),
        ...(f.type === 'DIGITAL' ? { category: f.category } : {}),
        ...(f.type === 'CLASS'
          ? {
              stock: Number(f.seats),
              classSchedule: {
                subject: f.subject,
                days: f.days,
                startTime: f.startTime,
                timeZone: 'Asia/Kolkata',
                level: f.level,
                mode: f.mode,
                teacherGender: f.teacherGender,
                audience: f.audience,
              },
            }
          : {}),
      });
      setF({ ...empty, type: f.type, category: f.category });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card form two-col" onSubmit={submit}>
      <h2 style={{ marginTop: 0, gridColumn: '1 / -1' }}>{title}</h2>
      <label>
        Type
        <select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as ListingInput['type'] })}>
          {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
      </label>
      <label>
        {f.type === 'CLASS' ? 'Fee per month (₹)' : 'Price (₹)'}
        <input value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} inputMode="decimal" placeholder="899" required />
      </label>
      <label style={{ gridColumn: '1 / -1' }}>
        Title
        <input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Tajweed Quran (Arabic, 15 lines)" required minLength={3} />
      </label>
      <label style={{ gridColumn: '1 / -1' }}>
        Description
        <textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} rows={3} />
      </label>
      {timed && (
        <label>
          Duration (minutes)
          <input value={f.duration} onChange={(e) => setF({ ...f, duration: e.target.value })} inputMode="numeric" />
        </label>
      )}
      {(f.type === 'PHYSICAL' || f.type === 'DIGITAL') && (
        <label>
          Category
          <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value as ProductCategory })}>
            {PRODUCT_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
          </select>
        </label>
      )}
      {f.type === 'PHYSICAL' && (
        <label>
          Stock
          <input value={f.stock} onChange={(e) => setF({ ...f, stock: e.target.value })} inputMode="numeric" />
        </label>
      )}
      {f.type === 'CLASS' && (
        <>
          <label>
            Subject
            <select value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value as ClassSchedule['subject'] })}>
              {CLASS_SUBJECTS.map((s) => <option key={s} value={s}>{SUBJECT_LABELS[s]}</option>)}
            </select>
          </label>
          <label>
            Start time (India time)
            <input type="time" value={f.startTime} onChange={(e) => setF({ ...f, startTime: e.target.value })} required />
          </label>
          <fieldset style={{ gridColumn: '1 / -1' }}>
            <legend>Days</legend>
            <div className="chips">
              {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                <button
                  type="button"
                  key={d}
                  className={`chip ${f.days.includes(d) ? 'active' : ''}`}
                  onClick={() => setF({ ...f, days: f.days.includes(d) ? f.days.filter((x) => x !== d) : [...f.days, d] })}
                >
                  {WEEKDAYS[d]}
                </button>
              ))}
            </div>
          </fieldset>
          <label>
            Level
            <select value={f.level} onChange={(e) => setF({ ...f, level: e.target.value as ClassSchedule['level'] })}>
              {CLASS_LEVELS.map((l) => <option key={l} value={l}>{l.charAt(0) + l.slice(1).toLowerCase()}</option>)}
            </select>
          </label>
          <label>
            Mode
            <select value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value as ClassSchedule['mode'] })}>
              <option value="ONLINE">Online</option>
              <option value="IN_PERSON">In person</option>
            </select>
          </label>
          <label>
            For
            <select value={f.audience} onChange={(e) => setF({ ...f, audience: e.target.value as ClassSchedule['audience'] })}>
              <option value="ALL">Everyone</option>
              <option value="KIDS">Children</option>
              <option value="SISTERS">Sisters</option>
              <option value="BROTHERS">Brothers</option>
            </select>
          </label>
          <label>
            Teacher
            <select value={f.teacherGender} onChange={(e) => setF({ ...f, teacherGender: e.target.value as ClassSchedule['teacherGender'] })}>
              <option value="MALE">Male teacher</option>
              <option value="FEMALE">Female teacher</option>
            </select>
          </label>
          <label>
            Seats
            <input value={f.seats} onChange={(e) => setF({ ...f, seats: e.target.value })} inputMode="numeric" />
          </label>
        </>
      )}
      <div style={{ gridColumn: '1 / -1' }}>
        <button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Add'}</button>
        {error && <span style={{ color: '#a32d2d', marginLeft: 12 }}>{error}</span>}
      </div>
    </form>
  );
}
