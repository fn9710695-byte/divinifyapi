'use client';

import { useState } from 'react';
import { call, setSession } from '@/lib/client';

/** Phone + one-time code sign-in. Calls onSignedIn once a token is saved. */
export function SignIn({ onSignedIn, title = 'Sign in' }: { onSignedIn: () => void; title?: string }) {
  const [phone, setPhone] = useState('+91');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      if (!sent) {
        const r = await call<{ devCode?: string }>('/auth/otp/request', { method: 'POST', body: { phone } });
        setSent(true);
        setMessage(r.devCode ? `Test mode: your code is ${r.devCode}` : 'We sent a 6-digit code by SMS.');
      } else {
        const r = await call<{ accessToken: string; user: { roles: string[] } }>('/auth/otp/verify', {
          method: 'POST',
          body: { phone, code },
        });
        setSession(r.accessToken, r.user.roles);
        onSignedIn();
      }
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card form" onSubmit={submit} style={{ maxWidth: 420 }}>
      <h2 style={{ marginTop: 0 }}>{title}</h2>
      <label>
        Phone number
        <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="+919876543210" />
      </label>
      {sent && (
        <label>
          6-digit code
          <input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" maxLength={6} autoFocus />
        </label>
      )}
      <button type="submit" disabled={busy}>
        {sent ? 'Verify and sign in' : 'Send code'}
      </button>
      {message && <p className="muted">{message}</p>}
    </form>
  );
}
