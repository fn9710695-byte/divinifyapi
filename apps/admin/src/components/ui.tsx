'use client';

import { useState } from 'react';
import { STATUS } from '@/lib/client';

/** A button that needs a second click to confirm, for actions that move money or can't be undone. */
export function ConfirmButton({
  label,
  confirmLabel,
  onConfirm,
  danger,
  disabled,
}: {
  label: string;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
  danger?: boolean;
  disabled?: boolean;
}) {
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!armed) {
    return (
      <button type="button" className={`ghost ${danger ? 'danger' : ''}`} disabled={disabled} onClick={() => setArmed(true)}>
        {label}
      </button>
    );
  }
  return (
    <span className="actions">
      <button
        type="button"
        className={danger ? 'danger' : ''}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await onConfirm();
          } finally {
            setBusy(false);
            setArmed(false);
          }
        }}
      >
        {busy ? 'Working…' : confirmLabel}
      </button>
      <button type="button" className="ghost" disabled={busy} onClick={() => setArmed(false)}>
        Keep
      </button>
    </span>
  );
}

/** A button that runs an action and disables itself while it runs. */
export function ActionButton({ label, onClick, ghost }: { label: string; onClick: () => Promise<void>; ghost?: boolean }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className={ghost ? 'ghost' : ''}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await onClick();
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? 'Working…' : label}
    </button>
  );
}

const TONE: Record<string, string> = {
  AWAITING_PAYMENT: 'grey', PENDING: 'warn', IN_REVIEW: 'warn', PAID: 'warn', DISPUTED: 'bad',
  CANCELLED: 'grey', REFUNDED: 'grey', REJECTED: 'bad', NO_SHOW: 'bad',
  CANCELLED_BY_CUSTOMER: 'grey', CANCELLED_BY_SCHOLAR: 'grey', RETURNED: 'grey',
};

export function Status({ value }: { value: string }) {
  return <span className={`badge ${TONE[value] ?? ''}`}>{STATUS[value] ?? value}</span>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="card empty">{children}</div>;
}
