'use client';

import { useCallback, useEffect, useState } from 'react';
import { SignIn } from '@/components/SignIn';
import {
  AccessRequests,
  Bookings,
  Orders,
  Overview,
  Products,
  ScholarRequests,
  Section,
  Summary,
} from '@/components/sections';
import { ApiError, call, getToken, signOut, when } from '@/lib/client';
import { ProductsManage } from '@/components/manage-products';
import { ScholarsManage, UsersManage } from '@/components/manage-people';
import { Reports } from '@/components/manage-reports';

interface Me {
  id: string;
  email: string | null;
  phone: string | null;
  roles: string[];
}
interface Access {
  isAdmin: boolean;
  request: { status: 'PENDING' | 'APPROVED' | 'REJECTED'; createdAt: string; decidedAt: string | null } | null;
  adminListSet?: boolean;
}

type Page = Section | 'm-products' | 'm-scholars' | 'm-users' | 'm-reports';
const NAV: (string | [Page, string, keyof Summary | null])[] = [
  ['overview', 'Today', null],
  'Approvals',
  ['scholars', 'Hafiz requests', 'scholarRequests'],
  ['products', 'New products', 'productReviews'],
  ['orders', 'Orders', 'ordersToApprove'],
  ['bookings', 'Bookings', 'bookingsToApprove'],
  ['access', 'Admin access', 'adminRequests'],
  'Manage',
  ['m-products', 'Products & classes', null],
  ['m-scholars', 'Hafiz & stores', null],
  ['m-users', 'Users & admins', null],
  ['m-reports', 'Sales & reports', null],
];

export default function AdminApp() {
  const [state, setState] = useState<'loading' | 'signed-out' | 'not-admin' | 'admin'>('loading');
  const [me, setMe] = useState<Me | null>(null);
  const [access, setAccess] = useState<Access | null>(null);
  const [section, setSection] = useState<Page>('overview');
  const [summary, setSummary] = useState<Summary | null>(null);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);

  const notify = useCallback((text: string, error?: boolean) => {
    if (!getToken()) setState('signed-out'); // the session expired during an action
    setNotice({ text, error });
  }, []);

  const loadSummary = useCallback(async () => {
    try {
      setSummary(await call<Summary>('/admin/summary'));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) setState('signed-out');
    }
  }, []);

  const start = useCallback(async () => {
    if (!getToken()) return setState('signed-out');
    try {
      const [user, acc] = await Promise.all([call<Me>('/me'), call<Access>('/admin-access/me')]);
      setMe(user);
      setAccess(acc);
      setState(acc.isAdmin ? 'admin' : 'not-admin');
      if (acc.isAdmin) loadSummary();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return setState('signed-out');
      setNotice({ text: (err as Error).message, error: true });
      setState('signed-out');
    }
  }, [loadSummary]);

  useEffect(() => {
    start();
  }, [start]);

  const leave = () => {
    signOut();
    setMe(null);
    setAccess(null);
    setSummary(null);
    setSection('overview');
    setState('signed-out');
  };

  if (state === 'loading') return <div className="center"><p style={{ color: '#f3d690' }}>Loading…</p></div>;
  if (state === 'signed-out') {
    return <SignIn notice={notice?.text} onSignedIn={() => { setNotice(null); setState('loading'); start(); }} />;
  }
  if (state === 'not-admin') return <RequestAccess me={me} access={access} onSignOut={leave} onChange={start} />;

  const go = (s: Page) => {
    setNotice(null);
    setSection(s);
  };
  const props = { notify, refresh: loadSummary };

  return (
    <div className="shell">
      <aside className="side">
        <div className="brand">
          Divinifyy<span>Admin</span>
        </div>
        {NAV.map((item) => {
          if (typeof item === 'string') return <div key={item} className="group">{item}</div>;
          const [key, label, countKey] = item;
          const n = countKey && summary ? summary[countKey] : null;
          return (
            <button key={key} type="button" className={`nav-item ${section === key ? 'active' : ''}`} onClick={() => go(key)}>
              {label}
              {n !== null && <span className={`count ${n ? '' : 'zero'}`}>{n}</span>}
            </button>
          );
        })}
        <div className="who">
          Signed in as<br />
          <b style={{ color: '#dfe8e2' }}>{me?.email ?? me?.phone}</b>
          <br />
          <button type="button" className="link" onClick={leave}>Sign out</button>
        </div>
      </aside>
      <main className="content">
        {notice && (
          <p className={`notice ${notice.error ? 'error' : ''}`} role="status">
            {notice.text}
          </p>
        )}
        {section === 'overview' && <Overview summary={summary} go={go} />}
        {section === 'scholars' && <ScholarRequests {...props} />}
        {section === 'products' && <Products {...props} />}
        {section === 'orders' && <Orders {...props} />}
        {section === 'bookings' && <Bookings {...props} />}
        {section === 'access' && <AccessRequests {...props} />}
        {section === 'm-products' && <ProductsManage notify={notify} />}
        {section === 'm-scholars' && <ScholarsManage notify={notify} />}
        {section === 'm-users' && me && <UsersManage notify={notify} meId={me.id} />}
        {section === 'm-reports' && <Reports notify={notify} />}
      </main>
    </div>
  );
}

/** Shown to someone who signed in but isn't an admin yet. */
function RequestAccess({
  me,
  access,
  onSignOut,
  onChange,
}: {
  me: Me | null;
  access: Access | null;
  onSignOut: () => void;
  onChange: () => void;
}) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const req = access?.request;

  async function ask(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await call('/admin-access/request', { method: 'POST', body: { note: note.trim() || undefined } });
      onChange();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="center">
      <div className="card auth">
        <p className="brand">Divinifyy Admin</p>
        <p>
          You&apos;re signed in as <b>{me?.email ?? me?.phone}</b>, but this account isn&apos;t an admin yet.
        </p>
        <p className="notice">
          {access?.adminListSet === false
            ? 'The main site has no ADMIN_EMAILS setting yet. In Vercel, add ADMIN_EMAILS (your email) to the main site project, redeploy it, then press Refresh.'
            : `If you're the owner, check that ${me?.email ?? 'this email'} is typed exactly the same in ADMIN_EMAILS on the main site project, redeploy it, then press Refresh.`}
        </p>
        {req?.status !== 'PENDING' && <button type="button" className="ghost" onClick={onChange}>Refresh</button>}
        {req?.status === 'PENDING' ? (
          <>
            <p className="notice">
              Your request was sent on {when(req.createdAt)}. An admin needs to approve it. Check back later, or press
              Refresh once they tell you it&apos;s done.
            </p>
            <button type="button" onClick={onChange}>Refresh</button>
          </>
        ) : (
          <form onSubmit={ask} style={{ display: 'grid', gap: 12 }}>
            {req?.status === 'REJECTED' && (
              <p className="notice error">Your last request was not approved. You can ask again.</p>
            )}
            <label>
              Why do you need admin access? (optional)
              <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="For example: I manage the Masjid-e-Rizwan listings" />
            </label>
            <button type="submit" disabled={busy}>{busy ? 'Sending…' : 'Request admin access'}</button>
            {error && <p className="notice error">{error}</p>}
          </form>
        )}
        <button type="button" className="ghost" onClick={onSignOut}>Sign out</button>
      </div>
    </div>
  );
}
