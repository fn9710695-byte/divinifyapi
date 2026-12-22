'use client';

import { useCallback, useEffect, useState } from 'react';
import { SCHOLAR_ROLES, SELLER_PLANS } from '@divinifyy/shared';
import { call, when } from '@/lib/client';
import { ActionButton, ConfirmButton, Empty, Status } from './ui';
import type { Notify } from './sections';

const ROLE: Record<string, string> = {
  IMAM: 'Imam', ALIM: 'Alim', ALIMAH: 'Alimah', MUFTI: 'Mufti', QARI: 'Qari', HAFIZ: 'Hafiz',
  QAZI: 'Qazi', TEACHER: 'Teacher', COUNSELLOR: 'Counsellor', SELLER: 'Seller',
};
const PLAN: Record<string, string> = { BASIC: 'Basic (20%/15% fee)', PRO: 'Pro (₹999/month)', INSTITUTION: 'Institution (₹2,999/month)' };

/** Search box plus paging, shared by both lists. */
function usePaged<T>(path: (q: string, filter: string, offset: number) => string, notify: Notify) {
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('');
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState<{ total: number; rows: T[] } | null>(null);
  const load = useCallback(async () => {
    try {
      setData(await call(path(q.trim(), filter, offset)));
    } catch (err) {
      notify((err as Error).message, true);
    }
  }, [q, filter, offset, notify, path]);
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);
  return { q, setQ: (v: string) => { setQ(v); setOffset(0); }, filter, setFilter: (v: string) => { setFilter(v); setOffset(0); }, offset, setOffset, data, load };
}

function Pager({ offset, total, setOffset }: { offset: number; total: number; setOffset: (n: number) => void }) {
  if (total <= 50) return null;
  return (
    <div className="pager">
      <button type="button" className="ghost" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 50))}>Previous</button>
      <span className="muted small">{offset + 1}–{Math.min(offset + 50, total)} of {total}</span>
      <button type="button" className="ghost" disabled={offset + 50 >= total} onClick={() => setOffset(offset + 50)}>Next</button>
    </div>
  );
}

function RoleChecks({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="checks">
      {SCHOLAR_ROLES.map((r) => (
        <label key={r}>
          <input type="checkbox" checked={value.includes(r)} onChange={(e) => onChange(e.target.checked ? [...value, r] : value.filter((x) => x !== r))} />
          {ROLE[r] ?? r}
        </label>
      ))}
    </div>
  );
}

// ---------- Hafiz, scholars and stores ----------

interface Store { id: string; name: string; slug: string; tagline: string | null; about: string | null; plan: string }
interface Scholar {
  id: string;
  displayName: string;
  roles: string[];
  city: string;
  bio: string | null;
  gender: string;
  languages: string[];
  homeVisitsAllowed: boolean;
  policeVerified: boolean;
  verificationStatus: string;
  email: string | null;
  phone: string | null;
  store: Store | null;
}

function AddScholar({ notify, onDone }: { notify: Notify; onDone: () => void }) {
  const [f, setF] = useState({ email: '', phone: '', displayName: '', roles: ['HAFIZ'] as string[], gender: 'MALE', city: '', languages: 'ur, en', homeVisitsAllowed: true, policeVerified: false, bio: '', storeName: '', slug: '' });
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const slug = f.slug.trim().toLowerCase();
      await call('/admin/scholars', {
        method: 'POST',
        body: {
          ...(f.email.trim() ? { email: f.email.trim() } : {}),
          ...(f.phone.trim().length > 4 ? { phone: f.phone.trim() } : {}),
          displayName: f.displayName.trim(),
          roles: f.roles,
          gender: f.gender,
          city: f.city.trim(),
          languages: f.languages.split(',').map((l) => l.trim()).filter(Boolean),
          homeVisitsAllowed: f.homeVisitsAllowed,
          policeVerified: f.policeVerified,
          bio: f.bio.trim() || undefined,
          ...(slug ? { store: { slug, name: f.storeName.trim() || f.displayName.trim() } } : {}),
        },
      });
      notify(`${f.displayName.trim()} is added and approved. They sign in with ${f.email.trim() || f.phone.trim()}.`);
      onDone();
    } catch (err) {
      notify((err as Error).message, true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="card form top" onSubmit={submit} style={{ marginBottom: 14 }}>
      <h3>Add a hafiz or scholar</h3>
      <div className="grid2">
        <label>Name<input value={f.displayName} onChange={(e) => setF({ ...f, displayName: e.target.value })} placeholder="Hafiz Abdullah" required /></label>
        <label>Email (they sign in with this)<input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} placeholder="name@gmail.com" /></label>
        <label>Phone (optional)<input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="+919876543210" inputMode="tel" /></label>
        <label>City<input value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} required /></label>
        <label>Gender
          <select value={f.gender} onChange={(e) => setF({ ...f, gender: e.target.value })}><option value="MALE">Male</option><option value="FEMALE">Female</option></select>
        </label>
        <label>Languages (comma separated)<input value={f.languages} onChange={(e) => setF({ ...f, languages: e.target.value })} /></label>
        <label>Store name (optional)<input value={f.storeName} onChange={(e) => setF({ ...f, storeName: e.target.value })} placeholder="Hafiz Abdullah Academy" /></label>
        <label>Store address (optional)<input value={f.slug} onChange={(e) => setF({ ...f, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') })} placeholder="hafiz-abdullah" /></label>
      </div>
      <RoleChecks value={f.roles} onChange={(roles) => setF({ ...f, roles })} />
      <label>About them<textarea value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} maxLength={2000} /></label>
      <div className="checks">
        <label><input type="checkbox" checked={f.homeVisitsAllowed} onChange={(e) => setF({ ...f, homeVisitsAllowed: e.target.checked })} />Offers home visits</label>
        <label><input type="checkbox" checked={f.policeVerified} onChange={(e) => setF({ ...f, policeVerified: e.target.checked })} />Police verification checked</label>
      </div>
      <div className="actions">
        <button type="submit" disabled={busy || !f.roles.length || (!f.email.trim() && f.phone.trim().length < 5)}>{busy ? 'Adding…' : 'Add and approve'}</button>
        <button type="button" className="ghost" onClick={onDone}>Cancel</button>
      </div>
    </form>
  );
}

function EditScholar({ s, notify, onDone }: { s: Scholar; notify: Notify; onDone: () => void }) {
  const [f, setF] = useState({ displayName: s.displayName, city: s.city, bio: s.bio ?? '', roles: s.roles, languages: s.languages.join(', '), homeVisitsAllowed: s.homeVisitsAllowed, policeVerified: s.policeVerified });
  const [st, setSt] = useState({ name: s.store?.name ?? '', tagline: s.store?.tagline ?? '', about: s.store?.about ?? '', plan: s.store?.plan ?? 'BASIC' });
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await call(`/admin/manage/scholars/${s.id}`, {
        method: 'PATCH',
        body: { ...f, displayName: f.displayName.trim(), city: f.city.trim(), languages: f.languages.split(',').map((l) => l.trim()).filter(Boolean) },
      });
      if (s.store) {
        await call(`/admin/manage/storefronts/${s.store.id}`, { method: 'PATCH', body: { ...st, name: st.name.trim() } });
      }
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
      <div className="grid2">
        <label>Name<input value={f.displayName} onChange={(e) => setF({ ...f, displayName: e.target.value })} required /></label>
        <label>City<input value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} required /></label>
        <label>Languages<input value={f.languages} onChange={(e) => setF({ ...f, languages: e.target.value })} /></label>
      </div>
      <RoleChecks value={f.roles} onChange={(roles) => setF({ ...f, roles })} />
      <label>About<textarea value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} maxLength={2000} /></label>
      <div className="checks">
        <label><input type="checkbox" checked={f.homeVisitsAllowed} onChange={(e) => setF({ ...f, homeVisitsAllowed: e.target.checked })} />Offers home visits</label>
        <label><input type="checkbox" checked={f.policeVerified} onChange={(e) => setF({ ...f, policeVerified: e.target.checked })} />Police verification checked</label>
      </div>
      {s.store && (
        <>
          <b>Store: divinifyy/s/{s.store.slug}</b>
          <div className="grid2">
            <label>Store name<input value={st.name} onChange={(e) => setSt({ ...st, name: e.target.value })} required /></label>
            <label>Tagline<input value={st.tagline} onChange={(e) => setSt({ ...st, tagline: e.target.value })} maxLength={200} /></label>
            <label>Seller plan
              <select value={st.plan} onChange={(e) => setSt({ ...st, plan: e.target.value })}>
                {SELLER_PLANS.map((p) => <option key={p} value={p}>{PLAN[p] ?? p}</option>)}
              </select>
            </label>
          </div>
          <label>About the store<textarea value={st.about} onChange={(e) => setSt({ ...st, about: e.target.value })} maxLength={5000} /></label>
        </>
      )}
      <div className="actions">
        <button type="submit" disabled={busy || !f.roles.length}>{busy ? 'Saving…' : 'Save changes'}</button>
        <button type="button" className="ghost" onClick={onDone}>Cancel</button>
      </div>
    </form>
  );
}

export function ScholarsManage({ notify }: { notify: Notify }) {
  const list = usePaged<Scholar>(
    useCallback((q, status, offset) => `/admin/manage/scholars?${new URLSearchParams({ offset: String(offset), ...(q ? { q } : {}), ...(status ? { status } : {}) })}`, []),
    notify,
  );
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const act = (fn: () => Promise<unknown>, ok: string) => async () => {
    try {
      await fn();
      notify(ok);
    } catch (err) {
      notify((err as Error).message, true);
    }
    await list.load();
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Hafiz, scholars & stores</h1>
          <p className="muted">Edit profiles and stores, suspend or restore a scholar, or add a new hafiz.</p>
        </div>
        {!adding && <button type="button" onClick={() => setAdding(true)}>Add hafiz</button>}
      </div>
      {adding && <AddScholar notify={notify} onDone={() => { setAdding(false); list.load(); }} />}
      <div className="toolbar">
        <input type="search" placeholder="Search name, city, email or phone" value={list.q} onChange={(e) => list.setQ(e.target.value)} />
        <select value={list.filter} onChange={(e) => list.setFilter(e.target.value)} aria-label="Status">
          <option value="">Any status</option><option value="APPROVED">Approved</option><option value="PENDING">Pending</option>
          <option value="IN_REVIEW">In review</option><option value="SUSPENDED">Suspended</option><option value="REJECTED">Rejected</option>
        </select>
        {list.data && <span className="muted small">{list.data.total} found</span>}
      </div>
      {!list.data ? <p className="muted">Loading…</p> : !list.data.rows.length ? <Empty>Nothing matches.</Empty> : (
        <div className="list">
          {list.data.rows.map((s) => (
            <div className="card" key={s.id}>
              <div className="row">
                <div>
                  <h3>{s.displayName}</h3>
                  <div className="facts">
                    <span>{s.roles.map((r) => ROLE[r] ?? r).join(', ')}</span>
                    <span>{s.city}</span>
                    {s.email && <span>{s.email}</span>}
                    {s.phone && <span>{s.phone}</span>}
                    <span>{s.store ? `Store: ${s.store.name}` : 'No store'}</span>
                    {s.policeVerified && <span>Police verified</span>}
                  </div>
                </div>
                <Status value={s.verificationStatus} />
              </div>
              {editing === s.id ? (
                <EditScholar s={s} notify={notify} onDone={() => { setEditing(null); list.load(); }} />
              ) : (
                <div className="actions" style={{ marginTop: 12 }}>
                  <button type="button" className="ghost" onClick={() => setEditing(s.id)}>Edit</button>
                  {s.verificationStatus === 'APPROVED' ? (
                    <ConfirmButton danger label="Suspend" confirmLabel={`Suspend ${s.displayName}`} onConfirm={act(() => call(`/admin/manage/scholars/${s.id}`, { method: 'PATCH', body: { verificationStatus: 'SUSPENDED' } }), `${s.displayName} is suspended and hidden from customers.`)} />
                  ) : (
                    <ActionButton ghost label={s.verificationStatus === 'SUSPENDED' ? 'Restore' : 'Approve'} onClick={act(() => call(`/admin/manage/scholars/${s.id}`, { method: 'PATCH', body: { verificationStatus: 'APPROVED' } }), `${s.displayName} is approved.`)} />
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {list.data && <Pager offset={list.offset} total={list.data.total} setOffset={list.setOffset} />}
    </>
  );
}

// ---------- Users and admins ----------

interface User { id: string; email: string | null; phone: string | null; name: string | null; roles: string[]; blockedAt: string | null; createdAt: string }

export function UsersManage({ notify, meId }: { notify: Notify; meId: string }) {
  const list = usePaged<User>(
    useCallback((q, role, offset) => `/admin/manage/users?${new URLSearchParams({ offset: String(offset), ...(q ? { q } : {}), ...(role ? { role } : {}) })}`, []),
    notify,
  );
  const act = (fn: () => Promise<unknown>, ok: string) => async () => {
    try {
      await fn();
      notify(ok);
    } catch (err) {
      notify((err as Error).message, true);
    }
    await list.load();
  };
  const withRole = (u: User, role: string, on: boolean) =>
    (on ? [...u.roles, role] : u.roles.filter((r) => r !== role)).filter((r) => r !== 'CUSTOMER');

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Users & admins</h1>
          <p className="muted">Find anyone by email, phone or name. Give or remove admin access, or block an account. Changes apply at once.</p>
        </div>
      </div>
      <div className="toolbar">
        <input type="search" placeholder="Search email, phone or name" value={list.q} onChange={(e) => list.setQ(e.target.value)} />
        <select value={list.filter} onChange={(e) => list.setFilter(e.target.value)} aria-label="Show">
          <option value="">Everyone</option><option value="ADMIN">Admins</option><option value="SCHOLAR">Scholars</option>
          <option value="SHARIAH_BOARD">Shariah board</option><option value="BLOCKED">Blocked</option>
        </select>
        {list.data && <span className="muted small">{list.data.total} found</span>}
      </div>
      {!list.data ? <p className="muted">Loading…</p> : !list.data.rows.length ? <Empty>Nothing matches.</Empty> : (
        <div className="list">
          {list.data.rows.map((u) => {
            const who = u.email ?? u.phone ?? 'Unknown';
            const me = u.id === meId;
            const admin = u.roles.includes('ADMIN');
            return (
              <div className="card" key={u.id}>
                <div className="row">
                  <div>
                    <h3>{who}{me && <span className="muted small"> (you)</span>}</h3>
                    <div className="facts">
                      {u.name && <span>{u.name}</span>}
                      {u.email && u.phone && <span>{u.phone}</span>}
                      <span>Joined {when(u.createdAt)}</span>
                    </div>
                  </div>
                  <span className="actions">
                    {u.blockedAt && <span className="badge bad">Blocked</span>}
                    {admin && <span className="badge warn">Admin</span>}
                    {u.roles.includes('SCHOLAR') && <span className="badge">Scholar</span>}
                    {u.roles.includes('SHARIAH_BOARD') && <span className="badge">Shariah board</span>}
                    {u.roles.length === 1 && !u.blockedAt && <span className="badge grey">Customer</span>}
                  </span>
                </div>
                {!me && (
                  <div className="actions" style={{ marginTop: 12 }}>
                    {admin ? (
                      <ConfirmButton danger label="Remove admin" confirmLabel={`Remove admin from ${who}`} onConfirm={act(() => call(`/admin/manage/users/${u.id}/roles`, { method: 'POST', body: { roles: withRole(u, 'ADMIN', false) } }), `${who} is no longer an admin.`)} />
                    ) : (
                      <ConfirmButton label="Make admin" confirmLabel={`Yes, make ${who} an admin`} onConfirm={act(() => call(`/admin/manage/users/${u.id}/roles`, { method: 'POST', body: { roles: withRole(u, 'ADMIN', true) } }), `${who} is now an admin.`)} />
                    )}
                    <ActionButton
                      ghost
                      label={u.roles.includes('SHARIAH_BOARD') ? 'Remove from Shariah board' : 'Add to Shariah board'}
                      onClick={act(() => call(`/admin/manage/users/${u.id}/roles`, { method: 'POST', body: { roles: withRole(u, 'SHARIAH_BOARD', !u.roles.includes('SHARIAH_BOARD')) } }), 'Roles updated.')}
                    />
                    {u.blockedAt ? (
                      <ActionButton ghost label="Unblock" onClick={act(() => call(`/admin/manage/users/${u.id}/block`, { method: 'POST', body: { blocked: false } }), `${who} can use Divinifyy again.`)} />
                    ) : (
                      <ConfirmButton danger label="Block" confirmLabel={`Block ${who}`} onConfirm={act(() => call(`/admin/manage/users/${u.id}/block`, { method: 'POST', body: { blocked: true } }), `${who} is blocked and signed out.`)} />
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      {list.data && <Pager offset={list.offset} total={list.data.total} setOffset={list.setOffset} />}
    </>
  );
}
