'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { formatINR } from '@divinifyy/shared';
import { ListingForm, ListingInput } from '@/components/ListingForm';
import { SignIn } from '@/components/SignIn';
import { ClientApiError, call, getToken, signOut } from '@/lib/client';

interface Store {
  id: string;
  slug: string;
  name: string;
  plan: string;
}
interface MyListing {
  id: string;
  type: string;
  title: string;
  pricePaise: number;
  stock: number | null;
  status: string;
  reviewNote: string | null;
}

const STATUS_LABEL: Record<string, string> = {
  PENDING_REVIEW: 'Waiting for review',
  LIVE: 'Live',
  REJECTED: 'Rejected',
  DRAFT: 'Draft',
  ARCHIVED: 'Archived',
};

/** Seller dashboard: open a store, add products and services, see their status. */
export default function Dashboard() {
  const [signedIn, setSignedIn] = useState(false);
  const [store, setStore] = useState<Store | null | 'none' | 'not-scholar'>(null);
  const [listings, setListings] = useState<MyListing[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [newStore, setNewStore] = useState({ slug: '', name: '', tagline: '' });

  const load = useCallback(async () => {
    try {
      const s = await call<Store>('/storefronts/me');
      setStore(s);
      setListings(await call<MyListing[]>('/listings/mine'));
    } catch (err) {
      if (err instanceof ClientApiError && err.status === 404) {
        const scholar = await call<{ verificationStatus: string } | null>('/scholars/me').catch(() => null);
        setStore(scholar && scholar.verificationStatus === 'APPROVED' ? 'none' : 'not-scholar');
      } else {
        setMessage((err as Error).message);
        if (err instanceof ClientApiError && err.status === 401) setSignedIn(false);
      }
    }
  }, []);

  useEffect(() => {
    if (getToken()) setSignedIn(true);
  }, []);
  useEffect(() => {
    if (signedIn) load();
  }, [signedIn, load]);

  async function createStore(e: React.FormEvent) {
    e.preventDefault();
    try {
      await call('/storefronts', { method: 'POST', body: { ...newStore, tagline: newStore.tagline || undefined } });
      setMessage('Your store is open.');
      load();
    } catch (err) {
      setMessage((err as Error).message);
    }
  }

  async function addListing(input: ListingInput) {
    await call('/listings', { method: 'POST', body: input });
    setMessage('Added. It will go live once our team has checked it.');
    load();
  }

  if (!signedIn) return <SignIn title="Seller sign in" onSignedIn={() => setSignedIn(true)} />;

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h1>Seller dashboard</h1>
        <button className="ghost" onClick={() => { signOut(); setSignedIn(false); }}>Sign out</button>
      </div>
      {message && <p className="notice">{message}</p>}

      {store === null && <p className="muted">Loading…</p>}

      {store === 'not-scholar' && (
        <div className="card">
          <p>Only verified scholars and sellers can open a store.</p>
          <p className="muted">
            Ask the Divinifyy team to add you, or apply in the Divinifyy app. Once approved, sign in here again.
          </p>
        </div>
      )}

      {store === 'none' && (
        <form className="card form" onSubmit={createStore} style={{ maxWidth: 520 }}>
          <h2 style={{ marginTop: 0 }}>Open your store</h2>
          <label>
            Store name
            <input value={newStore.name} onChange={(e) => setNewStore({ ...newStore, name: e.target.value })} required />
          </label>
          <label>
            Store address (divinifyy.com/s/…)
            <input value={newStore.slug} onChange={(e) => setNewStore({ ...newStore, slug: e.target.value.toLowerCase() })} placeholder="mufti-ahmed-hyderabad" required />
          </label>
          <label>
            Tagline (optional)
            <input value={newStore.tagline} onChange={(e) => setNewStore({ ...newStore, tagline: e.target.value })} />
          </label>
          <button type="submit">Open store</button>
        </form>
      )}

      {store && typeof store === 'object' && (
        <>
          <p>
            <strong>{store.name}</strong> · <Link href={`/s/${store.slug}`}>/s/{store.slug}</Link> ·{' '}
            <span className="muted">{store.plan} plan</span>
          </p>

          <ListingForm title="Add a product or service" onSubmit={addListing} />

          <h2>Your listings</h2>
          {listings.length === 0 ? (
            <p className="muted">Nothing yet. Add your first product above.</p>
          ) : (
            <div className="table-wrap">
              <table className="timetable">
                <thead>
                  <tr><th>Title</th><th>Type</th><th>Price</th><th>Stock</th><th>Status</th></tr>
                </thead>
                <tbody>
                  {listings.map((l) => (
                    <tr key={l.id}>
                      <td>{l.title}{l.reviewNote && <div className="muted" style={{ fontSize: 12 }}>{l.reviewNote}</div>}</td>
                      <td>{l.type.toLowerCase()}</td>
                      <td>{formatINR(l.pricePaise)}</td>
                      <td>{l.stock ?? '—'}</td>
                      <td><span className={`badge status-${l.status.toLowerCase()}`}>{STATUS_LABEL[l.status] ?? l.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </>
  );
}
