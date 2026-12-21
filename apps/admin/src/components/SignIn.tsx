'use client';

import { useState } from 'react';
import { call, setToken } from '@/lib/client';

/** Email sign-in with a 6-digit code. */
export function SignIn({ onSignedIn, notice }: { onSignedIn: () => void; notice?: string }) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      if (!sent) {
        const r = await call<{ devCode?: string }>('/auth/email/request', { method: 'POST', body: { email: email.trim() } });
        setSent(true);
        setMessage({
          text: r.devCode
            ? `Test mode: your code is ${r.devCode}`
            : `We emailed a 6-digit code to ${email.trim()}. Check spam if you don't see it.`,
        });
      } else {
        const r = await call<{ accessToken: string }>('/auth/email/verify', {
          method: 'POST',
          body: { email: email.trim(), code: code.trim() },
        });
        setToken(r.accessToken);
        onSignedIn();
      }
    } catch (err) {
      setMessage({ text: (err as Error).message, error: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="center">
      <form className="card auth" onSubmit={submit}>
        <div>
          <p className="brand">Divinifyy Admin</p>
          <p className="muted small">Sign in with your email. Admins approve requests, products, orders and bookings here.</p>
        </div>
        {notice && !message && <p className="notice">{notice}</p>}
        <label>
          Email address
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="you@gmail.com" disabled={sent} required />
        </label>
        {sent && (
          <label>
            6-digit code
            <input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus required />
          </label>
        )}
        <button type="submit" disabled={busy}>{busy ? 'Please wait…' : sent ? 'Verify and sign in' : 'Send code'}</button>
        {sent && (
          <button type="button" className="ghost" onClick={() => { setSent(false); setCode(''); setMessage(null); }}>
            Use a different email
          </button>
        )}
        {message && <p className={`notice ${message.error ? 'error' : ''}`}>{message.text}</p>}
      </form>
    </div>
  );
}
