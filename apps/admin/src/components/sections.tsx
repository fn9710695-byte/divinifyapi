'use client';

import { useCallback, useEffect, useState } from 'react';
import { call, rupees, when } from '@/lib/client';
import { ActionButton, ConfirmButton, Empty, Status } from './ui';

export type Notify = (text: string, error?: boolean) => void;
export interface Summary {
  scholarRequests: number;
  productReviews: number;
  adminRequests: number;
  ordersToApprove: number;
  bookingsToApprove: number;
}
export type Section = 'overview' | 'scholars' | 'products' | 'access' | 'orders' | 'bookings';

/** Loads a list and reloads it after each action. */
function useList<T>(path: string, notify: Notify) {
  const [rows, setRows] = useState<T[] | null>(null);
  const load = useCallback(async () => {
    try {
      setRows(await call<T[]>(path));
    } catch (err) {
      notify((err as Error).message, true);
      setRows([]);
    }
  }, [path, notify]);
  useEffect(() => {
    load();
  }, [load]);
  return { rows, load };
}

/** Runs an admin action, reports the result, then refreshes the list and counts. */
function useAct(notify: Notify, after: () => Promise<void> | void) {
  return (fn: () => Promise<unknown>, ok: string) => async () => {
    try {
      await fn();
      notify(ok);
    } catch (err) {
      notify((err as Error).message, true);
    }
    await after();
  };
}

const ROLE: Record<string, string> = {
  IMAM: 'Imam', ALIM: 'Alim', ALIMAH: 'Alimah', MUFTI: 'Mufti', QARI: 'Qari', HAFIZ: 'Hafiz',
  QAZI: 'Qazi', TEACHER: 'Teacher', COUNSELLOR: 'Counsellor', SELLER: 'Seller',
};

// ---------- Overview ----------

export function Overview({ summary, go }: { summary: Summary | null; go: (s: Section) => void }) {
  const tiles: [Section, string, number | undefined][] = [
    ['scholars', 'Hafiz and scholar requests', summary?.scholarRequests],
    ['products', 'Products to review', summary?.productReviews],
    ['access', 'Admin access requests', summary?.adminRequests],
    ['orders', 'Orders to approve', summary?.ordersToApprove],
    ['bookings', 'Bookings to confirm', summary?.bookingsToApprove],
  ];
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Today</h1>
          <p className="muted">Everything waiting for a decision. Click a box to open it.</p>
        </div>
      </div>
      <div className="stats">
        {tiles.map(([key, label, n]) => (
          <button key={key} type="button" className="card stat" onClick={() => go(key)}>
            <span className="muted small">{label}</span>
            <b>{n ?? '–'}</b>
          </button>
        ))}
      </div>
    </>
  );
}

// ---------- Hafiz and scholar requests ----------

interface Scholar {
  id: string;
  displayName: string;
  roles: string[];
  city: string;
  school: string | null;
  gender: string;
  languages: string[];
  bio: string | null;
  homeVisitsAllowed: boolean;
  verificationStatus: string;
  createdAt: string;
}

export function ScholarRequests({ notify, refresh }: { notify: Notify; refresh: () => void }) {
  const pending = useList<Scholar>('/admin/scholars?status=PENDING', notify);
  const review = useList<Scholar>('/admin/scholars?status=IN_REVIEW', notify);
  const [police, setPolice] = useState<Record<string, boolean>>({});
  const reload = async () => {
    await Promise.all([pending.load(), review.load()]);
    refresh();
  };
  const act = useAct(notify, reload);
  const rows = pending.rows && review.rows ? [...pending.rows, ...review.rows] : null;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Hafiz and scholar requests</h1>
          <p className="muted">People who applied to join. Approve to list them publicly and let them take bookings.</p>
        </div>
      </div>
      {!rows ? <p className="muted">Loading…</p> : !rows.length ? <Empty>No requests waiting.</Empty> : (
        <div className="list">
          {rows.map((s) => (
            <div className="card" key={s.id}>
              <div className="row">
                <div>
                  <h3>{s.displayName}</h3>
                  <div className="facts">
                    <span>{s.roles.map((r) => ROLE[r] ?? r).join(', ')}</span>
                    <span>{s.city}</span>
                    {s.school && <span>{s.school.charAt(0) + s.school.slice(1).toLowerCase()}</span>}
                    <span>{s.gender === 'FEMALE' ? 'Female' : 'Male'}</span>
                    <span>Speaks {s.languages.join(', ')}</span>
                    <span>{s.homeVisitsAllowed ? 'Offers home visits' : 'No home visits'}</span>
                    <span>Applied {when(s.createdAt)}</span>
                  </div>
                  {s.bio && <p style={{ marginTop: 8 }}>{s.bio}</p>}
                </div>
                <Status value={s.verificationStatus} />
              </div>
              <div className="actions" style={{ marginTop: 12 }}>
                <label className="check">
                  <input type="checkbox" checked={!!police[s.id]} onChange={(e) => setPolice({ ...police, [s.id]: e.target.checked })} />
                  Police verification checked
                </label>
                <ActionButton
                  label="Approve"
                  onClick={act(
                    () => call(`/admin/scholars/${s.id}/decision`, { method: 'POST', body: { decision: 'APPROVE', policeVerified: !!police[s.id] } }),
                    `${s.displayName} is approved.`,
                  )}
                />
                <ConfirmButton
                  danger
                  label="Reject"
                  confirmLabel={`Reject ${s.displayName}`}
                  onConfirm={act(() => call(`/admin/scholars/${s.id}/decision`, { method: 'POST', body: { decision: 'REJECT' } }), `${s.displayName} was rejected.`)}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

// ---------- Products ----------

interface Listing {
  id: string;
  title: string;
  description: string | null;
  type: string;
  category: string | null;
  pricePaise: number;
  stock: number | null;
  storefrontId: string;
  createdAt: string;
}
const TYPE: Record<string, string> = { PHYSICAL: 'Product', DIGITAL: 'Digital', SERVICE: 'Service', CONSULTATION: 'Consultation', CLASS: 'Class' };

export function Products({ notify, refresh }: { notify: Notify; refresh: () => void }) {
  const list = useList<Listing>('/admin/listings/pending', notify);
  const [stores, setStores] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  useEffect(() => {
    call<{ id: string; name: string }[]>('/admin/storefronts')
      .then((s) => setStores(Object.fromEntries(s.map((x) => [x.id, x.name]))))
      .catch(() => undefined);
  }, []);
  const act = useAct(notify, async () => {
    await list.load();
    refresh();
  });

  return (
    <>
      <div className="page-head">
        <div>
          <h1>New products</h1>
          <p className="muted">Products and services sellers added. They show in the shop only after you approve them.</p>
        </div>
      </div>
      {!list.rows ? <p className="muted">Loading…</p> : !list.rows.length ? <Empty>No products waiting for review.</Empty> : (
        <div className="list">
          {list.rows.map((l) => (
            <div className="card" key={l.id}>
              <div className="row">
                <div>
                  <h3>{l.title}</h3>
                  <div className="facts">
                    <span><b style={{ color: 'var(--ink)' }}>{rupees(l.pricePaise)}</b></span>
                    <span>{TYPE[l.type] ?? l.type}</span>
                    {l.category && <span>{l.category.replace(/_/g, ' ').toLowerCase()}</span>}
                    {l.stock !== null && l.stock !== undefined && <span>{l.stock} in stock</span>}
                    <span>Store: {stores[l.storefrontId] ?? '…'}</span>
                    <span>Added {when(l.createdAt)}</span>
                  </div>
                  {l.description && <p style={{ marginTop: 8 }}>{l.description}</p>}
                </div>
              </div>
              <div style={{ marginTop: 12, display: 'grid', gap: 8 }}>
                <input
                  placeholder="Note to the seller (optional, shown if rejected)"
                  value={notes[l.id] ?? ''}
                  onChange={(e) => setNotes({ ...notes, [l.id]: e.target.value })}
                  maxLength={500}
                />
                <div className="actions">
                  <ActionButton
                    label="Approve and publish"
                    onClick={act(() => call(`/admin/listings/${l.id}/review`, { method: 'POST', body: { approve: true, note: notes[l.id] || undefined } }), `"${l.title}" is now in the shop.`)}
                  />
                  <ConfirmButton
                    danger
                    label="Reject"
                    confirmLabel="Confirm reject"
                    onConfirm={act(() => call(`/admin/listings/${l.id}/review`, { method: 'POST', body: { approve: false, note: notes[l.id] || undefined } }), `"${l.title}" was rejected.`)}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

// ---------- Admin access requests ----------

interface AccessRequest {
  id: string;
  status: string;
  note: string | null;
  createdAt: string;
  decidedAt: string | null;
  email: string | null;
  phone: string | null;
  name: string | null;
}

export function AccessRequests({ notify, refresh }: { notify: Notify; refresh: () => void }) {
  const [status, setStatus] = useState<'PENDING' | 'APPROVED' | 'REJECTED'>('PENDING');
  const list = useList<AccessRequest>(`/admin/access-requests?status=${status}`, notify);
  const act = useAct(notify, async () => {
    await list.load();
    refresh();
  });

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Admin access requests</h1>
          <p className="muted">People who signed in here and asked to become admins. Approving gives them full access to this site.</p>
        </div>
      </div>
      <div className="chips">
        {(['PENDING', 'APPROVED', 'REJECTED'] as const).map((s) => (
          <button key={s} type="button" className={`chip ${status === s ? 'active' : ''}`} onClick={() => setStatus(s)}>
            {s === 'PENDING' ? 'Waiting' : s === 'APPROVED' ? 'Approved' : 'Rejected'}
          </button>
        ))}
      </div>
      {!list.rows ? <p className="muted">Loading…</p> : !list.rows.length ? <Empty>Nothing here.</Empty> : (
        <div className="list">
          {list.rows.map((r) => (
            <div className="card" key={r.id}>
              <div className="row">
                <div>
                  <h3>{r.email ?? r.phone ?? 'Unknown'}</h3>
                  <div className="facts">
                    {r.name && <span>{r.name}</span>}
                    {r.email && r.phone && <span>{r.phone}</span>}
                    <span>Asked {when(r.createdAt)}</span>
                    {r.decidedAt && <span>Decided {when(r.decidedAt)}</span>}
                  </div>
                  {r.note && <p style={{ marginTop: 8 }}>“{r.note}”</p>}
                </div>
                <Status value={r.status} />
              </div>
              {r.status === 'PENDING' && (
                <div className="actions" style={{ marginTop: 12 }}>
                  <ConfirmButton
                    label="Approve as admin"
                    confirmLabel={`Yes, make ${r.email ?? r.phone} an admin`}
                    onConfirm={act(() => call(`/admin/access-requests/${r.id}/decision`, { method: 'POST', body: { approve: true } }), `${r.email ?? r.phone} is now an admin.`)}
                  />
                  <ActionButton
                    ghost
                    label="Reject"
                    onClick={act(() => call(`/admin/access-requests/${r.id}/decision`, { method: 'POST', body: { approve: false } }), 'Request rejected.')}
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

// ---------- Orders ----------

interface Order {
  id: string;
  status: string;
  totalPaise: number;
  shippingAddress: string | null;
  createdAt: string;
  customerEmail: string | null;
  customerPhone: string | null;
  customerName: string | null;
  subOrders: { id: string; status: string; grossPaise: number; storeName: string; items: { title: string; quantity: number; unitPricePaise: number }[] }[];
}
type OrderFilter = 'approve' | 'all' | 'unpaid' | 'closed';

export function Orders({ notify, refresh }: { notify: Notify; refresh: () => void }) {
  const list = useList<Order>('/admin/orders', notify);
  const [filter, setFilter] = useState<OrderFilter>('approve');
  const act = useAct(notify, async () => {
    await list.load();
    refresh();
  });
  const needsApproval = (o: Order) => o.status === 'PAID' && o.subOrders.some((s) => s.status === 'PAID');
  const shown = (list.rows ?? []).filter((o) =>
    filter === 'all' ? true : filter === 'approve' ? needsApproval(o) : filter === 'unpaid' ? o.status === 'AWAITING_PAYMENT' : ['CANCELLED', 'REFUNDED'].includes(o.status),
  );

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Orders</h1>
          <p className="muted">Approve paid orders, update delivery, cancel unpaid ones or refund before they ship. Latest 100.</p>
        </div>
      </div>
      <div className="chips">
        {([['approve', 'Needs approval'], ['unpaid', 'Unpaid'], ['closed', 'Cancelled or refunded'], ['all', 'All']] as const).map(([k, label]) => (
          <button key={k} type="button" className={`chip ${filter === k ? 'active' : ''}`} onClick={() => setFilter(k)}>{label}</button>
        ))}
      </div>
      {!list.rows ? <p className="muted">Loading…</p> : !shown.length ? <Empty>No orders here.</Empty> : (
        <div className="list">
          {shown.map((o) => {
            const refundable = o.status === 'PAID' && o.subOrders.every((s) => ['PAID', 'ACCEPTED'].includes(s.status));
            return (
              <div className="card" key={o.id}>
                <div className="row">
                  <div>
                    <h3>{rupees(o.totalPaise)} · {o.customerName ?? o.customerEmail ?? o.customerPhone}</h3>
                    <div className="facts">
                      <span>{when(o.createdAt)}</span>
                      {o.customerName && o.customerEmail && <span>{o.customerEmail}</span>}
                      {o.customerPhone && (o.customerName || o.customerEmail) && <span>{o.customerPhone}</span>}
                      <span>Order {o.id.slice(0, 8)}</span>
                    </div>
                    {o.shippingAddress && <p className="small muted" style={{ marginTop: 6 }}>Ship to: {o.shippingAddress}</p>}
                  </div>
                  <span className="actions">
                    {needsApproval(o) && <span className="badge warn">Needs approval</span>}
                    <Status value={o.status} />
                  </span>
                </div>
                <div className="items">
                  {o.subOrders.map((s) => (
                    <div key={s.id} className="part">
                      <div>
                        <b>{s.storeName}</b> · {rupees(s.grossPaise)}
                        <div className="muted small">{s.items.map((i) => `${i.quantity} × ${i.title}`).join(', ')}</div>
                      </div>
                      <div className="actions">
                        <Status value={s.status} />
                        {o.status === 'PAID' && s.status === 'ACCEPTED' && (
                          <ActionButton ghost label="Mark shipped" onClick={act(() => call(`/admin/sub-orders/${s.id}/status`, { method: 'POST', body: { status: 'SHIPPED' } }), 'Marked as shipped.')} />
                        )}
                        {o.status === 'PAID' && ['ACCEPTED', 'SHIPPED'].includes(s.status) && (
                          <ActionButton ghost label="Mark delivered" onClick={act(() => call(`/admin/sub-orders/${s.id}/status`, { method: 'POST', body: { status: 'DELIVERED' } }), 'Marked as delivered.')} />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="actions" style={{ marginTop: 12 }}>
                  {needsApproval(o) && (
                    <ActionButton label="Approve order" onClick={act(() => call(`/admin/orders/${o.id}/approve`, { method: 'POST' }), 'Order approved. The seller can now pack it.')} />
                  )}
                  {o.status === 'AWAITING_PAYMENT' && (
                    <ConfirmButton danger label="Cancel order" confirmLabel="Confirm cancel" onConfirm={act(() => call(`/admin/orders/${o.id}/cancel`, { method: 'POST' }), 'Order cancelled and stock released.')} />
                  )}
                  {refundable && (
                    <ConfirmButton
                      danger
                      label="Refund"
                      confirmLabel={`Refund ${rupees(o.totalPaise)} to the customer`}
                      onConfirm={act(() => call(`/admin/orders/${o.id}/refund`, { method: 'POST', body: { note: 'Refunded by admin' } }), `Refund of ${rupees(o.totalPaise)} started.`)}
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

// ---------- Bookings ----------

interface Booking {
  id: string;
  status: string;
  startsAt: string;
  address: string | null;
  amountPaise: number;
  createdAt: string;
  service: string;
  scholarName: string;
  customerEmail: string | null;
  customerPhone: string | null;
  customerName: string | null;
}

export function Bookings({ notify, refresh }: { notify: Notify; refresh: () => void }) {
  const list = useList<Booking>('/admin/bookings', notify);
  const [filter, setFilter] = useState<'confirm' | 'upcoming' | 'all'>('confirm');
  const act = useAct(notify, async () => {
    await list.load();
    refresh();
  });
  const shown = (list.rows ?? []).filter((b) =>
    filter === 'all' ? true : filter === 'confirm' ? b.status === 'PAID' : ['CONFIRMED', 'EN_ROUTE', 'IN_PROGRESS'].includes(b.status),
  );

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Bookings</h1>
          <p className="muted">Confirm paid bookings for the scholar, or refund them. Latest 100.</p>
        </div>
      </div>
      <div className="chips">
        {([['confirm', 'Needs confirming'], ['upcoming', 'Confirmed'], ['all', 'All']] as const).map(([k, label]) => (
          <button key={k} type="button" className={`chip ${filter === k ? 'active' : ''}`} onClick={() => setFilter(k)}>{label}</button>
        ))}
      </div>
      {!list.rows ? <p className="muted">Loading…</p> : !shown.length ? <Empty>No bookings here.</Empty> : (
        <div className="list">
          {shown.map((b) => (
            <div className="card" key={b.id}>
              <div className="row">
                <div>
                  <h3>{b.service} · {b.scholarName}</h3>
                  <div className="facts">
                    <span><b style={{ color: 'var(--ink)' }}>{when(b.startsAt)}</b></span>
                    <span>{rupees(b.amountPaise)}</span>
                    <span>{b.customerName ?? b.customerEmail ?? b.customerPhone}</span>
                    {b.customerEmail && b.customerName && <span>{b.customerEmail}</span>}
                    {b.customerPhone && (b.customerName || b.customerEmail) && <span>{b.customerPhone}</span>}
                  </div>
                  {b.address && <p className="small muted" style={{ marginTop: 6 }}>At: {b.address}</p>}
                </div>
                <span className="actions">
                  {b.status === 'PAID' && <span className="badge warn">Needs confirming</span>}
                  <Status value={b.status} />
                </span>
              </div>
              {['PAID', 'DISPUTED', 'CANCELLED_BY_SCHOLAR'].includes(b.status) && (
                <div className="actions" style={{ marginTop: 12 }}>
                  {b.status === 'PAID' && (
                    <ActionButton label="Confirm booking" onClick={act(() => call(`/admin/bookings/${b.id}/approve`, { method: 'POST' }), 'Booking confirmed.')} />
                  )}
                  <ConfirmButton
                    danger
                    label="Refund"
                    confirmLabel={`Refund ${rupees(b.amountPaise)}`}
                    onConfirm={act(() => call(`/admin/bookings/${b.id}/refund`, { method: 'POST' }), `Refund of ${rupees(b.amountPaise)} started.`)}
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
