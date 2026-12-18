'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { formatINR } from '@divinifyy/shared';
import { SignIn } from '@/components/SignIn';
import { CartLine, call, getCart, getToken, saveCart } from '@/lib/client';

interface Checkout {
  keyId: string;
  providerOrderId: string;
  amountPaise: number;
  devMode: boolean;
}

declare global {
  interface Window {
    Razorpay?: new (opts: Record<string, unknown>) => { open: () => void };
  }
}

function loadRazorpay(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.Razorpay) return resolve();
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Could not load Razorpay checkout'));
    document.body.appendChild(s);
  });
}

export default function CartPage() {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [address, setAddress] = useState('');
  const [signedIn, setSignedIn] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setLines(getCart());
    setSignedIn(!!getToken());
  }, []);

  const update = (next: CartLine[]) => {
    setLines(next);
    saveCart(next);
  };
  const total = lines.reduce((s, l) => s + l.pricePaise * l.quantity, 0);
  const needsAddress = lines.some((l) => l.type === 'PHYSICAL');

  async function checkout() {
    setBusy(true);
    setStatus(null);
    try {
      const order = await call<{ id: string }>('/orders', {
        method: 'POST',
        body: {
          items: lines.map((l) => ({ listingId: l.listingId, quantity: l.quantity })),
          ...(needsAddress ? { shippingAddress: address } : {}),
        },
      });
      const co = await call<Checkout>('/payments/checkout', {
        method: 'POST',
        body: { purpose: 'ORDER', referenceId: order.id },
      });

      if (co.devMode) {
        // No Razorpay keys configured: simulate a successful payment (test mode).
        await call('/payments/dev/capture', { method: 'POST', body: { providerOrderId: co.providerOrderId } });
        update([]);
        setStatus(`Order placed (test payment of ${formatINR(co.amountPaise)}). Order ${order.id.slice(0, 8)}.`);
        return;
      }

      await loadRazorpay();
      new window.Razorpay!({
        key: co.keyId,
        amount: co.amountPaise,
        currency: 'INR',
        name: 'Divinifyy',
        order_id: co.providerOrderId,
        handler: async (resp: Record<string, string>) => {
          await call('/payments/verify', { method: 'POST', body: resp });
          update([]);
          setStatus(`Payment received. Order ${order.id.slice(0, 8)} is confirmed.`);
        },
      }).open();
    } catch (err) {
      setStatus((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1>Your cart</h1>
      {status && <p className="notice">{status}</p>}
      {lines.length === 0 ? (
        <p className="muted">
          Your cart is empty. <Link href="/shop">Go to the shop</Link>
        </p>
      ) : (
        <div className="card">
          {lines.map((l) => (
            <div key={l.listingId} className="cart-line">
              <div>
                <strong>{l.title}</strong>
                <div className="muted" style={{ fontSize: 13 }}>
                  {l.storeName}
                  {l.type === 'CLASS' && ` · ${l.quantity} month${l.quantity > 1 ? 's' : ''} of class fees`}
                </div>
              </div>
              <div className="qty">
                <button type="button" className="ghost" onClick={() => update(lines.map((x) => (x.listingId === l.listingId ? { ...x, quantity: Math.max(1, x.quantity - 1) } : x)))}>−</button>
                <span>{l.quantity}</span>
                <button type="button" className="ghost" onClick={() => update(lines.map((x) => (x.listingId === l.listingId ? { ...x, quantity: Math.min(50, x.quantity + 1) } : x)))}>+</button>
              </div>
              <div className="price">{formatINR(l.pricePaise * l.quantity)}</div>
              <button type="button" className="ghost" onClick={() => update(lines.filter((x) => x.listingId !== l.listingId))}>Remove</button>
            </div>
          ))}
          <p className="price" style={{ textAlign: 'right', fontSize: 18 }}>Total {formatINR(total)}</p>

          {!signedIn ? (
            <SignIn title="Sign in to check out" onSignedIn={() => setSignedIn(true)} />
          ) : (
            <div className="form">
              {needsAddress && (
                <label>
                  Delivery address
                  <textarea value={address} onChange={(e) => setAddress(e.target.value)} rows={3} placeholder="House, street, area, city, PIN code" />
                </label>
              )}
              <button type="button" onClick={checkout} disabled={busy || (needsAddress && address.trim().length < 5)}>
                {busy ? 'Placing order…' : `Pay ${formatINR(total)}`}
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
