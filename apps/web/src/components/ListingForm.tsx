'use client';

import { useState } from 'react';
import { rupeesToPaise } from '@divinifyy/shared';

export interface ListingInput {
  type: 'SERVICE' | 'CONSULTATION' | 'CLASS' | 'DIGITAL' | 'PHYSICAL';
  title: string;
  description?: string;
  pricePaise: number;
  durationMinutes?: number;
  stock?: number;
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
  const empty = { type: 'PHYSICAL' as ListingInput['type'], title: '', description: '', price: '', duration: '60', stock: '10' };
  const [f, setF] = useState(empty);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const timed = f.type === 'SERVICE' || f.type === 'CONSULTATION' || f.type === 'CLASS';

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const price = Number(f.price);
    if (!price || price <= 0) return setError('Enter a price in rupees');
    setBusy(true);
    try {
      await onSubmit({
        type: f.type,
        title: f.title.trim(),
        description: f.description.trim() || undefined,
        pricePaise: rupeesToPaise(price),
        ...(timed ? { durationMinutes: Number(f.duration) } : {}),
        ...(f.type === 'PHYSICAL' ? { stock: Number(f.stock) } : {}),
      });
      setF({ ...empty, type: f.type });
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
        Price (₹)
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
      {f.type === 'PHYSICAL' && (
        <label>
          Stock
          <input value={f.stock} onChange={(e) => setF({ ...f, stock: e.target.value })} inputMode="numeric" />
        </label>
      )}
      <div style={{ gridColumn: '1 / -1' }}>
        <button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Add'}</button>
        {error && <span style={{ color: '#a32d2d', marginLeft: 12 }}>{error}</span>}
      </div>
    </form>
  );
}
