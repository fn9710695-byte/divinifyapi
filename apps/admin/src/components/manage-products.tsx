'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  CLASS_LEVELS,
  CLASS_MODES,
  CLASS_SUBJECTS,
  ClassSchedule,
  PRODUCT_CATEGORIES,
  SUBJECT_LABELS,
  WEEKDAYS,
  scheduleText,
} from '@divinifyy/shared';
import { call, rupees, toPaise } from '@/lib/client';
import { ActionButton, ConfirmButton, Empty } from './ui';
import type { Notify } from './sections';

type ListingType = 'PHYSICAL' | 'DIGITAL' | 'SERVICE' | 'CONSULTATION' | 'CLASS';
interface Listing {
  id: string;
  storefrontId: string;
  storeName: string;
  type: ListingType;
  title: string;
  description: string | null;
  pricePaise: number;
  durationMinutes: number | null;
  stock: number | null;
  category: string | null;
  classSchedule: ClassSchedule | null;
  status: string;
}
const TYPE_LABEL: Record<ListingType, string> = { PHYSICAL: 'Product', DIGITAL: 'Digital', SERVICE: 'Service', CONSULTATION: 'Consultation', CLASS: 'Class' };
const STATUS_LABEL: Record<string, string> = { LIVE: 'Live', DRAFT: 'Hidden', ARCHIVED: 'Archived', PENDING_REVIEW: 'In review', REJECTED: 'Rejected' };
const LEVEL: Record<string, string> = { KIDS: 'Kids', BEGINNER: 'Beginner', INTERMEDIATE: 'Intermediate', ADVANCED: 'Advanced' };
const timed = (t: ListingType) => t === 'SERVICE' || t === 'CONSULTATION' || t === 'CLASS';
const counted = (t: ListingType) => t === 'PHYSICAL' || t === 'CLASS';

const blankSchedule = (): ClassSchedule => ({
  subject: 'TAJWEED',
  days: [1, 3, 5],
  startTime: '17:00',
  timeZone: 'Asia/Kolkata',
  level: 'BEGINNER',
  mode: 'ONLINE',
  teacherGender: 'MALE',
  audience: 'ALL',
});

/** Picks a class's subject, days, time and who it's for. */
function ScheduleEditor({ value, onChange }: { value: ClassSchedule; onChange: (s: ClassSchedule) => void }) {
  const set = <K extends keyof ClassSchedule>(k: K, v: ClassSchedule[K]) => onChange({ ...value, [k]: v });
  return (
    <div className="card" style={{ background: 'var(--bg)' }}>
      <b>Class timetable</b>
      <div className="grid2" style={{ marginTop: 10 }}>
        <label>Subject
          <select value={value.subject} onChange={(e) => set('subject', e.target.value as ClassSchedule['subject'])}>
            {CLASS_SUBJECTS.map((s) => <option key={s} value={s}>{SUBJECT_LABELS[s]}</option>)}
          </select>
        </label>
        <label>Starts at (India time)
          <input type="time" value={value.startTime} onChange={(e) => set('startTime', e.target.value)} />
        </label>
        <label>Level
          <select value={value.level} onChange={(e) => set('level', e.target.value as ClassSchedule['level'])}>
            {CLASS_LEVELS.map((l) => <option key={l} value={l}>{LEVEL[l]}</option>)}
          </select>
        </label>
        <label>Where
          <select value={value.mode} onChange={(e) => set('mode', e.target.value as ClassSchedule['mode'])}>
            {CLASS_MODES.map((m) => <option key={m} value={m}>{m === 'ONLINE' ? 'Online' : 'In person'}</option>)}
          </select>
        </label>
        <label>For
          <select value={value.audience} onChange={(e) => set('audience', e.target.value as ClassSchedule['audience'])}>
            <option value="ALL">Everyone</option><option value="KIDS">Kids</option><option value="SISTERS">Sisters</option><option value="BROTHERS">Brothers</option>
          </select>
        </label>
        <label>Teacher
          <select value={value.teacherGender} onChange={(e) => set('teacherGender', e.target.value as ClassSchedule['teacherGender'])}>
            <option value="MALE">Male</option><option value="FEMALE">Female</option>
          </select>
        </label>
      </div>
      <div className="checks" style={{ marginTop: 10 }}>
        {WEEKDAYS.map((d, i) => (
          <label key={d}>
            <input
              type="checkbox"
              checked={value.days.includes(i)}
              onChange={(e) => set('days', e.target.checked ? [...value.days, i].sort() : value.days.filter((x) => x !== i))}
            />
            {d}
          </label>
        ))}
      </div>
    </div>
  );
}

interface Draft {
  title: string;
  price: string;
  stock: string;
  category: string;
  duration: string;
  description: string;
  schedule: ClassSchedule;
}
const draftOf = (l?: Listing): Draft => ({
  title: l?.title ?? '',
  price: l ? String(l.pricePaise / 100) : '',
  stock: l?.stock !== null && l?.stock !== undefined ? String(l.stock) : '',
  category: l?.category ?? '',
  duration: l?.durationMinutes ? String(l.durationMinutes) : '',
  description: l?.description ?? '',
  schedule: l?.classSchedule ?? blankSchedule(),
});

/** The fields every product form shares; turns a draft into an API body. */
function ListingFields({ type, d, setD }: { type: ListingType; d: Draft; setD: (d: Draft) => void }) {
  return (
    <>
      <div className="grid2">
        <label>Name<input value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} maxLength={160} required /></label>
        <label>Price (₹)<input value={d.price} onChange={(e) => setD({ ...d, price: e.target.value })} inputMode="decimal" placeholder="e.g. 499" required /></label>
        {counted(type) && (
          <label>{type === 'CLASS' ? 'Seats left' : 'In stock'}<input value={d.stock} onChange={(e) => setD({ ...d, stock: e.target.value.replace(/\D/g, '') })} inputMode="numeric" required={type === 'PHYSICAL'} /></label>
        )}
        {timed(type) && (
          <label>Length (minutes)<input value={d.duration} onChange={(e) => setD({ ...d, duration: e.target.value.replace(/\D/g, '') })} inputMode="numeric" required /></label>
        )}
        {type === 'PHYSICAL' && (
          <label>Category
            <select value={d.category} onChange={(e) => setD({ ...d, category: e.target.value })}>
              <option value="">Choose…</option>
              {PRODUCT_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
            </select>
          </label>
        )}
      </div>
      <label>Description<textarea value={d.description} onChange={(e) => setD({ ...d, description: e.target.value })} maxLength={5000} /></label>
      {type === 'CLASS' && <ScheduleEditor value={d.schedule} onChange={(schedule) => setD({ ...d, schedule })} />}
    </>
  );
}

function bodyOf(type: ListingType, d: Draft) {
  const pricePaise = toPaise(d.price);
  if (!pricePaise) throw new Error('Enter a price in rupees, like 499 or 1299.50');
  if (type === 'CLASS' && !d.schedule.days.length) throw new Error('Pick at least one day for the class');
  return {
    title: d.title.trim(),
    pricePaise,
    description: d.description.trim() || undefined,
    ...(counted(type) && d.stock !== '' ? { stock: Number(d.stock) } : {}),
    ...(timed(type) && d.duration ? { durationMinutes: Number(d.duration) } : {}),
    ...(type === 'PHYSICAL' && d.category ? { category: d.category } : {}),
    ...(type === 'CLASS' ? { classSchedule: d.schedule } : {}),
  };
}

function AddProduct({ notify, onDone }: { notify: Notify; onDone: () => void }) {
  const [stores, setStores] = useState<{ id: string; name: string }[]>([]);
  const [store, setStore] = useState('');
  const [type, setType] = useState<ListingType>('PHYSICAL');
  const [d, setD] = useState<Draft>(draftOf());
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    call<{ id: string; name: string }[]>('/admin/storefronts').then(setStores).catch((e) => notify(e.message, true));
  }, [notify]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await call(`/admin/storefronts/${store}/listings`, { method: 'POST', body: { type, ...bodyOf(type, d) } });
      notify(`"${d.title.trim()}" is added and live in the shop.`);
      onDone();
    } catch (err) {
      notify((err as Error).message, true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card form top" onSubmit={submit} style={{ marginBottom: 14 }}>
      <h3>Add a product, class or service</h3>
      <div className="grid2">
        <label>Store
          <select value={store} onChange={(e) => setStore(e.target.value)} required>
            <option value="">Choose a store…</option>
            {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label>Kind
          <select value={type} onChange={(e) => setType(e.target.value as ListingType)}>
            {(Object.keys(TYPE_LABEL) as ListingType[]).map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
          </select>
        </label>
      </div>
      <ListingFields type={type} d={d} setD={setD} />
      <div className="actions">
        <button type="submit" disabled={busy}>{busy ? 'Adding…' : 'Add and publish'}</button>
        <button type="button" className="ghost" onClick={onDone}>Cancel</button>
      </div>
    </form>
  );
}

function EditListing({ l, notify, onDone }: { l: Listing; notify: Notify; onDone: () => void }) {
  const [d, setD] = useState<Draft>(draftOf(l));
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const body = bodyOf(l.type, d);
      await call(`/admin/manage/listings/${l.id}`, { method: 'PATCH', body: { ...body, description: d.description.trim() } });
      notify('Saved.');
      onDone();
    } catch (err) {
      notify((err as Error).message, true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="form" onSubmit={submit}>
      <ListingFields type={l.type} d={d} setD={setD} />
      <div className="actions">
        <button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
        <button type="button" className="ghost" onClick={onDone}>Cancel</button>
      </div>
    </form>
  );
}

export function ProductsManage({ notify }: { notify: Notify }) {
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState<{ total: number; rows: Listing[] } | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    const p = new URLSearchParams({ offset: String(offset) });
    if (q.trim()) p.set('q', q.trim());
    if (type) p.set('type', type);
    if (status) p.set('status', status);
    try {
      setData(await call(`/admin/manage/listings?${p}`));
    } catch (err) {
      notify((err as Error).message, true);
    }
  }, [q, type, status, offset, notify]);
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const act = (fn: () => Promise<unknown>, ok: string) => async () => {
    try {
      const r = (await fn()) as { result?: string };
      notify(r?.result === 'ARCHIVED' ? 'This product has orders or bookings, so it was archived (hidden) instead of deleted.' : ok);
    } catch (err) {
      notify((err as Error).message, true);
    }
    await load();
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Products & classes</h1>
          <p className="muted">Everything sold on Divinifyy. Edit prices, stock and timetables, hide items, or add new ones.</p>
        </div>
        {!adding && <button type="button" onClick={() => setAdding(true)}>Add product</button>}
      </div>
      {adding && <AddProduct notify={notify} onDone={() => { setAdding(false); load(); }} />}
      <div className="toolbar">
        <input type="search" placeholder="Search by name or store" value={q} onChange={(e) => { setQ(e.target.value); setOffset(0); }} />
        <select value={type} onChange={(e) => { setType(e.target.value); setOffset(0); }} aria-label="Kind">
          <option value="">All kinds</option>
          {(Object.keys(TYPE_LABEL) as ListingType[]).map((t) => <option key={t} value={t}>{TYPE_LABEL[t] === 'Class' ? 'Classes' : `${TYPE_LABEL[t]}s`}</option>)}
        </select>
        <select value={status} onChange={(e) => { setStatus(e.target.value); setOffset(0); }} aria-label="Status">
          <option value="">Any status</option>
          {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        {data && <span className="muted small">{data.total} found</span>}
      </div>
      {!data ? <p className="muted">Loading…</p> : !data.rows.length ? <Empty>Nothing matches.</Empty> : (
        <div className="list">
          {data.rows.map((l) => (
            <div className="card" key={l.id}>
              <div className="row">
                <div>
                  <h3>{l.title}</h3>
                  <div className="facts">
                    <span><b style={{ color: 'var(--ink)' }}>{rupees(l.pricePaise)}</b></span>
                    <span>{TYPE_LABEL[l.type]}</span>
                    <span>{l.storeName}</span>
                    {l.stock !== null && <span>{l.stock} {l.type === 'CLASS' ? 'seats left' : 'in stock'}</span>}
                    {l.category && <span>{PRODUCT_CATEGORIES.find((c) => c.key === l.category)?.label ?? l.category}</span>}
                    {l.classSchedule && <span>{SUBJECT_LABELS[l.classSchedule.subject]} · {scheduleText(l.classSchedule, l.durationMinutes)}</span>}
                  </div>
                </div>
                <span className={`badge ${l.status === 'LIVE' ? '' : l.status === 'REJECTED' ? 'bad' : l.status === 'PENDING_REVIEW' ? 'warn' : 'grey'}`}>{STATUS_LABEL[l.status] ?? l.status}</span>
              </div>
              {editing === l.id ? (
                <EditListing l={l} notify={notify} onDone={() => { setEditing(null); load(); }} />
              ) : (
                <div className="actions" style={{ marginTop: 12 }}>
                  <button type="button" className="ghost" onClick={() => setEditing(l.id)}>Edit</button>
                  {l.status === 'LIVE' ? (
                    <ActionButton ghost label="Hide from shop" onClick={act(() => call(`/admin/manage/listings/${l.id}`, { method: 'PATCH', body: { status: 'DRAFT' } }), 'Hidden from the shop.')} />
                  ) : ['DRAFT', 'ARCHIVED'].includes(l.status) ? (
                    <ActionButton ghost label="Show in shop" onClick={act(() => call(`/admin/manage/listings/${l.id}`, { method: 'PATCH', body: { status: 'LIVE' } }), 'Back in the shop.')} />
                  ) : null}
                  <ConfirmButton danger label="Delete" confirmLabel={`Delete "${l.title}"`} onConfirm={act(() => call(`/admin/manage/listings/${l.id}`, { method: 'DELETE' }), 'Deleted.')} />
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {data && data.total > 50 && (
        <div className="pager">
          <button type="button" className="ghost" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 50))}>Previous</button>
          <span className="muted small">{offset + 1}–{Math.min(offset + 50, data.total)} of {data.total}</span>
          <button type="button" className="ghost" disabled={offset + 50 >= data.total} onClick={() => setOffset(offset + 50)}>Next</button>
        </div>
      )}
    </>
  );
}
