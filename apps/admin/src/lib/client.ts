'use client';

/**
 * API calls for the admin site. The sign-in token is kept apart from the main
 * website's, so signing out of one doesn't touch the other. Tokens last 15
 * minutes; after that the admin signs in again with a new code.
 */
const TOKEN_KEY = 'divinifyy.admin.token';

function store(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

export const getToken = () => store()?.getItem(TOKEN_KEY) ?? null;
export const setToken = (t: string) => store()?.setItem(TOKEN_KEY, t);
export const signOut = () => store()?.removeItem(TOKEN_KEY);

/** Roles written into the sign-in token when it was issued (they don't update until the next sign-in). */
export function tokenRoles(): string[] {
  const t = getToken();
  try {
    const payload = JSON.parse(atob(t!.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return Array.isArray(payload.roles) ? payload.roles : [];
  } catch {
    return [];
  }
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function call<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = getToken();
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: init.method ?? 'GET',
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new ApiError(0, "Can't reach the server. Check your connection and try again.");
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && token) signOut();
  if (!res.ok) {
    const msg = Array.isArray(data.message) ? data.message.join(', ') : data.message;
    throw new ApiError(res.status, msg ?? `The server returned an error (${res.status}). Try again in a minute.`);
  }
  return data as T;
}

export const rupees = (paise: number) =>
  `₹${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

export const when = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });

/** Status codes shown in plain words. */
export const STATUS: Record<string, string> = {
  AWAITING_PAYMENT: 'Awaiting payment',
  PAID: 'Paid',
  ACCEPTED: 'Approved',
  SHIPPED: 'Shipped',
  DELIVERED: 'Delivered',
  SETTLED: 'Paid out',
  CANCELLED: 'Cancelled',
  REFUNDED: 'Refunded',
  RETURNED: 'Returned',
  CONFIRMED: 'Confirmed',
  EN_ROUTE: 'On the way',
  IN_PROGRESS: 'In progress',
  COMPLETED: 'Completed',
  CANCELLED_BY_CUSTOMER: 'Cancelled by customer',
  CANCELLED_BY_SCHOLAR: 'Cancelled by scholar',
  NO_SHOW: 'No-show',
  DISPUTED: 'Disputed',
  PENDING: 'Pending',
  IN_REVIEW: 'In review',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
};

/** Downloads a file from the API (sent with the sign-in token) and saves it. */
export async function download(path: string, filename: string) {
  const token = getToken();
  const res = await fetch(`/api${path}`, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new ApiError(res.status, data.message ?? `Download failed (${res.status})`);
  }
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** "₹1,299.50" typed by an admin → 129950 paise; null if it isn't a price. */
export function toPaise(text: string): number | null {
  const n = Number(String(text).replace(/[₹,\s]/g, ''));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
}

/** Today in India, as YYYY-MM-DD, optionally some days back. */
export function indiaDate(daysBack = 0): string {
  return new Date(Date.now() + 5.5 * 3_600_000 - daysBack * 86_400_000).toISOString().slice(0, 10);
}
