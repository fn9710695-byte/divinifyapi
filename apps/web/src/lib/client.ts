'use client';

/**
 * Browser-side helpers: the signed-in user's token, API calls and the cart.
 * The token lives in localStorage; it expires after 15 minutes, after which
 * the user signs in again with a new code.
 */
import { API_URL } from './api';

const TOKEN_KEY = 'divinifyy.token';
const ROLES_KEY = 'divinifyy.roles';
const CART_KEY = 'divinifyy.cart';

function store(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function getToken(): string | null {
  return store()?.getItem(TOKEN_KEY) ?? null;
}

export function getRoles(): string[] {
  try {
    return JSON.parse(store()?.getItem(ROLES_KEY) ?? '[]');
  } catch {
    return [];
  }
}

export function setSession(token: string, roles: string[]) {
  store()?.setItem(TOKEN_KEY, token);
  store()?.setItem(ROLES_KEY, JSON.stringify(roles));
}

export function signOut() {
  store()?.removeItem(TOKEN_KEY);
  store()?.removeItem(ROLES_KEY);
}

export class ClientApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function call<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = getToken();
  const res = await fetch(`${API_URL}${path}`, {
    method: init.method ?? 'GET',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) signOut();
  if (!res.ok) {
    const msg = Array.isArray(data.message) ? data.message.join(', ') : data.message;
    throw new ClientApiError(res.status, msg ?? `Request failed (${res.status})`);
  }
  return data as T;
}

// ---------- Cart ----------

export interface CartLine {
  listingId: string;
  title: string;
  pricePaise: number;
  storeName: string;
  type: 'DIGITAL' | 'PHYSICAL' | 'CLASS';
  /** Products: units. Classes: months of fees. */
  quantity: number;
}

export function getCart(): CartLine[] {
  try {
    return JSON.parse(store()?.getItem(CART_KEY) ?? '[]');
  } catch {
    return [];
  }
}

export function saveCart(lines: CartLine[]) {
  store()?.setItem(CART_KEY, JSON.stringify(lines));
  window.dispatchEvent(new Event('cart-changed'));
}

export function addToCart(line: Omit<CartLine, 'quantity'>) {
  const cart = getCart();
  const existing = cart.find((l) => l.listingId === line.listingId);
  if (existing) existing.quantity = Math.min(50, existing.quantity + 1);
  else cart.push({ ...line, quantity: 1 });
  saveCart(cart);
}
