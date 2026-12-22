'use client';

import { useCallback, useEffect, useState } from 'react';
import { SCHOLAR_ROLES, SCHOOLS, formatINR } from '@divinifyy/shared';
import { ListingForm, ListingInput } from '@/components/ListingForm';
import { SignIn } from '@/components/SignIn';
import { ClientApiError, call, getRoles, getToken, signOut } from '@/lib/client';

type Tab = 'scholar' | 'product' | 'review' | 'applications';

interface StoreRow { id: string; slug: string; name: string; scholar: string }
interface Pending { id: string; title: string; type: string; pricePaise: number; reviewNote: string | null; storefrontId: string }
interface Application { id: string; displayName: string; roles: string[]; city: string; school: string | null }

const ROLE_LABEL: Record<string, string> = {
  IMAM: 'Imam', ALIM: 'Alim', ALIMAH: 'Alimah', MUFTI: 'Mufti', QARI: 'Qari', HAFIZ: 'Hafiz',
  QAZI: 'Qazi', TEACHER: 'Teacher', COUNSELLOR: 'Counsellor', SELLER: 'Seller',
};

/** Add a hafiz, imam or other scholar directly, already verified. */
function AddScholar({ onDone }: { onDone: (msg: string) => void }) {
  const empty = {
    phone: '+91', email: '', displayName: '', roles: ['HAFIZ'] as string[], school: 'HANAFI', gender: 'MALE',
    languages: 'ur, hi', city: '', homeVisitsAllowed: true, policeVerified: false,
    openStore: true, slug: '', storeName: '',
  };
  const [f, setF] = useState(empty);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const r = await call<{ scholar: { displayName: string }; storefront: { slug: string } | null }>('/admin/scholars', {
        method: 'POST',
        body: {
          ...(f.phone.trim().length > 3 ? { phone: f.phone.trim() } : {}),
          ...(f.email.trim() ? { email: f.email.trim() } : {}),
          displayName: f.displayName.trim(),
          faith: 'ISLAM',
          roles: f.roles,
          school: f.school,
          gender: f.gender,
          languages: f.languages.split(',').map((l) => l.trim()).filter(Boolean),
          city: f.city.trim(),
          homeVisitsAllowed: f.homeVisitsAllowed,
          policeVerified: f.policeVerified,
          ...(f.openStore ? { store: { slug: f.slug.trim(), name: f.storeName.trim() || f.displayName.trim() } } : {}),
        },
      });
      onDone(
        `${r.scholar.displayName} added and verified${r.storefront ? `, with a store at /s/${r.storefront.slug}` : ''}. They can sign in with ${[f.phone.trim().length > 3 ? f.phone.trim() : '', f.email.trim()].filter(Boolean).join(' or ')}.`,
      );
      setF(empty);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const toggleRole = (role: string) =>
    setF({ ...f, roles: f.roles.includes(role) ? f.roles.filter((r) => r !== role) : [...f.roles, role] });

  return (
    <form className="card form two-col" onSubmit={submit}>
      <h2 style={{ marginTop: 0, gridColumn: '1 / -1' }}>Add a hafiz or scholar</h2>
      <label>
        Full name
        <input value={f.displayName} onChange={(e) => setF({ ...f, displayName: e.target.value })} placeholder="Hafiz Yusuf" required />
      </label>
      <label>
        Email (they sign in with this)
        <input value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} type="email" inputMode="email" placeholder="name@gmail.com" />
      </label>
      <label>
        Phone (optional)
        <input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} inputMode="tel" />
      </label>
      <fieldset style={{ gridColumn: '1 / -1' }}>
        <legend>Roles</legend>
        <div className="chips">
          {SCHOLAR_ROLES.map((r) => (
            <button type="button" key={r} className={`chip ${f.roles.includes(r) ? 'active' : ''}`} onClick={() => toggleRole(r)}>
              {ROLE_LABEL[r]}
            </button>
          ))}
        </div>
      </fieldset>
      <label>
        School
        <select value={f.school} onChange={(e) => setF({ ...f, school: e.target.value })}>
          {SCHOOLS.map((s) => <option key={s} value={s}>{s.charAt(0) + s.slice(1).toLowerCase()}</option>)}
        </select>
      </label>
      <label>
        Gender
        <select value={f.gender} onChange={(e) => setF({ ...f, gender: e.target.value })}>
          <option value="MALE">Male</option>
          <option value="FEMALE">Female</option>
        </select>
      </label>
      <label>
        City
        <input value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} placeholder="Hyderabad" required />
      </label>
      <label>
        Languages (comma-separated)
        <input value={f.languages} onChange={(e) => setF({ ...f, languages: e.target.value })} />
      </label>
      <label className="check">
        <input type="checkbox" checked={f.homeVisitsAllowed} onChange={(e) => setF({ ...f, homeVisitsAllowed: e.target.checked })} />
        Offers home visits
      </label>
      <label className="check">
        <input type="checkbox" checked={f.policeVerified} onChange={(e) => setF({ ...f, policeVerified: e.target.checked })} />
        Police verification done
      </label>
      <label className="check" style={{ gridColumn: '1 / -1' }}>
        <input type="checkbox" checked={f.openStore} onChange={(e) => setF({ ...f, openStore: e.target.checked })} />
        Open their store now
      </label>
      {f.openStore && (
        <>
          <label>
            Store address (divinifyy.com/s/…)
            <input value={f.slug} onChange={(e) => setF({ ...f, slug: e.target.value.toLowerCase() })} placeholder="hafiz-yusuf" required />
          </label>
          <label>
            Store name
            <input value={f.storeName} onChange={(e) => setF({ ...f, storeName: e.target.value })} placeholder="Hafiz Yusuf Quran Classes" />
          </label>
        </>
      )}
      <div style={{ gridColumn: '1 / -1' }}>
        <button type="submit" disabled={!f.roles.length}>Add and verify</button>
        {error && <span style={{ color: '#a32d2d', marginLeft: 12 }}>{error}</span>}
      </div>
    </form>
  );
}

export default function AdminPage() {
  const [signedIn, setSignedIn] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [tab, setTab] = useState<Tab>('scholar');
  const [message, setMessage] = useState<string | null>(null);
  const [stores, setStores] = useState<StoreRow[]>([]);
  const [storeId, setStoreId] = useState('');
  const [pending, setPending] = useState<Pending[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);

  const load = useCallback(async () => {
    try {
      const [s, p, a] = await Promise.all([
        call<StoreRow[]>('/admin/storefronts'),
        call<Pending[]>('/admin/listings/pending'),
        call<Application[]>('/admin/scholars?status=PENDING'),
      ]);
      setStores(s);
      setStoreId((cur) => cur || s[0]?.id || '');
      setPending(p);
      setApplications(a);
    } catch (err) {
      if (err instanceof ClientApiError && (err.status === 401 || err.status === 403)) setIsAdmin(false);
      setMessage((err as Error).message);
    }
  }, []);

  useEffect(() => {
    if (getToken()) {
      setSignedIn(true);
      setIsAdmin(getRoles().includes('ADMIN'));
    }
  }, []);
  useEffect(() => {
    if (signedIn && isAdmin) load();
  }, [signedIn, isAdmin, load]);

  const done = (msg: string) => {
    setMessage(msg);
    load();
  };

  if (!signedIn) {
    return (
      <SignIn
        title="Admin sign in"
        onSignedIn={() => {
          setSignedIn(true);
          setIsAdmin(getRoles().includes('ADMIN'));
        }}
      />
    );
  }
  if (!isAdmin) {
    return (
      <div className="card">
        <p>This account isn&apos;t an admin.</p>
        <p className="muted">Admins sign in with an email listed in the site&apos;s ADMIN_EMAILS setting.</p>
        <button className="ghost" onClick={() => { signOut(); setSignedIn(false); }}>Sign in with another account</button>
      </div>
    );
  }

  const storeName = (id: string) => stores.find((s) => s.id === id)?.name ?? '';

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h1>Admin</h1>
        <button className="ghost" onClick={() => { signOut(); setSignedIn(false); }}>Sign out</button>
      </div>
      <div className="chips" style={{ marginBottom: 16 }}>
        <button className={`chip ${tab === 'scholar' ? 'active' : ''}`} onClick={() => setTab('scholar')}>Add hafiz or scholar</button>
        <button className={`chip ${tab === 'product' ? 'active' : ''}`} onClick={() => setTab('product')}>Add product</button>
        <button className={`chip ${tab === 'review' ? 'active' : ''}`} onClick={() => setTab('review')}>Review listings ({pending.length})</button>
        <button className={`chip ${tab === 'applications' ? 'active' : ''}`} onClick={() => setTab('applications')}>Applications ({applications.length})</button>
      </div>
      {message && <p className="notice">{message}</p>}

      {tab === 'scholar' && <AddScholar onDone={done} />}

      {tab === 'product' && (
        stores.length === 0 ? (
          <p className="muted">There are no stores yet. Add a scholar with a store first.</p>
        ) : (
          <>
            <label className="form" style={{ maxWidth: 420, marginBottom: 12 }}>
              Store
              <select value={storeId} onChange={(e) => setStoreId(e.target.value)}>
                {stores.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.scholar})</option>)}
              </select>
            </label>
            <ListingForm
              title={`Add a product to ${storeName(storeId)}`}
              onSubmit={async (input: ListingInput) => {
                await call(`/admin/storefronts/${storeId}/listings`, { method: 'POST', body: input });
                done(`"${input.title}" is live in ${storeName(storeId)}.`);
              }}
            />
          </>
        )
      )}

      {tab === 'review' && (
        pending.length === 0 ? <p className="muted">Nothing waiting for review.</p> : (
          <div className="grid">
            {pending.map((l) => (
              <div key={l.id} className="card">
                <span className="badge">{l.type.toLowerCase()}</span>
                <h3 style={{ margin: '8px 0 4px' }}>{l.title}</h3>
                <p className="muted">{storeName(l.storefrontId)} · {formatINR(l.pricePaise)}</p>
                {l.reviewNote && <p style={{ color: '#a32d2d' }}>{l.reviewNote}</p>}
                <div style={{ display: 'flex', gap: 8 }}>
                  <button onClick={async () => { await call(`/admin/listings/${l.id}/review`, { method: 'POST', body: { approve: true } }); done(`Approved "${l.title}".`); }}>Approve</button>
                  <button className="ghost" onClick={async () => { await call(`/admin/listings/${l.id}/review`, { method: 'POST', body: { approve: false, note: 'Not approved by admin' } }); done(`Rejected "${l.title}".`); }}>Reject</button>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {tab === 'applications' && (
        applications.length === 0 ? <p className="muted">No pending applications.</p> : (
          <div className="grid">
            {applications.map((a) => (
              <div key={a.id} className="card">
                <h3 style={{ margin: '0 0 4px' }}>{a.displayName}</h3>
                <p className="muted">{a.roles.map((r) => ROLE_LABEL[r] ?? r).join(', ')} · {a.city}{a.school ? ` · ${a.school.toLowerCase()}` : ''}</p>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button onClick={async () => { await call(`/admin/scholars/${a.id}/decision`, { method: 'POST', body: { decision: 'APPROVE' } }); done(`Approved ${a.displayName}.`); }}>Approve</button>
                  <button className="ghost" onClick={async () => { await call(`/admin/scholars/${a.id}/decision`, { method: 'POST', body: { decision: 'REJECT' } }); done(`Rejected ${a.displayName}.`); }}>Reject</button>
                </div>
              </div>
            ))}
          </div>
        )
      )}
    </>
  );
}
