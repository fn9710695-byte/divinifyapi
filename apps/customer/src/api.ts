/**
 * Minimal API client for the customer app. Point API_URL at your machine's
 * LAN address when testing on a phone (localhost is the phone itself).
 */
export const API_URL = 'http://localhost:4000/api';

let token: string | null = null;
export const setToken = (t: string | null) => {
  token = t;
};

export async function call<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    method: init.method ?? 'GET',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message ?? `Request failed (${res.status})`);
  return data as T;
}

export interface PrayerTimes {
  date: string;
  hijri: { text: string };
  times: Record<string, string>;
  ramadan: { sehriEnds: string; iftar: string };
}

export interface Scholar {
  id: string;
  displayName: string;
  school: string | null;
  roles: string[];
  languages: string[];
  city: string;
}
