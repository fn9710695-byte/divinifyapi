'use client';

import { useState } from 'react';
import { call, setSession } from '@/lib/client';

type Method = 'email' | 'phone';

/**
 * Sign-in with a one-time code sent by email (default) or SMS.
 * Calls onSignedIn once a token is saved.
 */
export function SignIn({ onSignedIn, title = 'Sign in' }: { onSignedIn: () => void; title?: string }) {
  const [method, setMethod] = useState<Method>('email');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('+91');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const target = method === 'email' ? { email: email.trim() } : { phone: phone.trim() };
  const base = method === 'email' ? '/auth/email' : '/auth/otp';

  function switchTo(m: Method) {
    setMethod(m);
    setSent(false);
    setCode('');
    setMessage(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      if (!sent) {
        const r = await call<{ devCode?: string }>(`${base}/request`, { method: 'POST', body: target });
        setSent(true);
        setMessage(
          r.devCode
            ? `Test mode: your code is ${r.devCode}`
            : method === 'email'
              ? `We emailed a 6-digit code to ${email.trim()}. Check your spam folder if it isn't in your inbox.`
              : 'We sent a 6-digit code by SMS.',
        );
      } else {
        const r = await call<{ accessToken: string; user: { roles: string[] } }>(`${base}/verify`, {
          method: 'POST',
          body: { ...target, code: code.trim() },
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
      <div className="chips" role="tablist" aria-label="Sign in with">
        <button type="button" role="tab" aria-selected={method === 'email'} className={`chip ${method === 'email' ? 'active' : ''}`} onClick={() => switchTo('email')}>
          Email
        </button>
        <button type="button" role="tab" aria-selected={method === 'phone'} className={`chip ${method === 'phone' ? 'active' : ''}`} onClick={() => switchTo('phone')}>
          Phone
        </button>
      </div>
      {method === 'email' ? (
        <label>
          Email address
          <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" inputMode="email" autoComplete="email" placeholder="you@gmail.com" disabled={sent} required />
        </label>
      ) : (
        <label>
          Phone number
          <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="tel" placeholder="+919876543210" disabled={sent} required />
        </label>
      )}
      {sent && (
        <label>
          6-digit code
          <input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus />
        </label>
      )}
      <button type="submit" disabled={busy}>
        {sent ? 'Verify and sign in' : 'Send code'}
      </button>
      {sent && (
        <button type="button" className="link" onClick={() => switchTo(method)} disabled={busy}>
          Use a different {method === 'email' ? 'email' : 'number'}
        </button>
      )}
      {message && <p className="muted">{message}</p>}
    </form>
  );
}
