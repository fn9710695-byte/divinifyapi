/**
 * Where to reach the API.
 * - In the browser: NEXT_PUBLIC_API_URL, or "/api" on the same domain (Vercel).
 * - On the server: the private Vercel service binding (API_INTERNAL_URL) when
 *   present, otherwise the public URL. Server code needs an absolute URL.
 */
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? '/api';

function serverBase(): string {
  if (process.env.API_INTERNAL_URL) {
    return `${process.env.API_INTERNAL_URL.replace(/\/$/, '')}/api`;
  }
  if (API_URL.startsWith('http')) return API_URL;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}${API_URL}`;
  // Netlify: the deploy's own URL (previews included), then the site URL.
  const netlify = process.env.DEPLOY_PRIME_URL ?? process.env.URL;
  if (netlify) return `${netlify.replace(/\/$/, '')}${API_URL}`;
  return `http://localhost:4000${API_URL}`;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Server-side fetch helper with a revalidation window for cacheable pages. */
export async function api<T>(path: string, init?: RequestInit & { revalidate?: number }): Promise<T> {
  const { revalidate, ...rest } = init ?? {};
  const res = await fetch(`${serverBase()}${path}`, {
    ...rest,
    headers: { 'content-type': 'application/json', ...(rest.headers ?? {}) },
    next: revalidate !== undefined ? { revalidate } : undefined,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(res.status, body.message ?? res.statusText);
  }
  return res.json() as Promise<T>;
}

export interface PrayerTimesResponse {
  date: string;
  hijri: { text: string };
  times: Record<'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha', string>;
  prayers: { key: string; name: string; time: string; at: string }[];
  sunrise: string;
  ramadan: { sehriEnds: string; iftar: string };
}

export interface ProductListing extends Listing {
  stock: number | null;
  category: string | null;
  classSchedule: import('@divinifyy/shared').ClassSchedule | null;
  store: { slug: string; name: string };
  teacher?: { name: string; city: string; school: string | null };
}

export interface ScholarSummary {
  id: string;
  displayName: string;
  school: string | null;
  roles: string[];
  languages: string[];
  city: string;
}

export interface Listing {
  id: string;
  type: 'SERVICE' | 'CONSULTATION' | 'CLASS' | 'DIGITAL' | 'PHYSICAL';
  title: string;
  description: string | null;
  pricePaise: number;
  durationMinutes: number | null;
  category?: string | null;
  classSchedule?: import('@divinifyy/shared').ClassSchedule | null;
}

export interface Storefront {
  slug: string;
  name: string;
  tagline: string | null;
  about: string | null;
  followers: number;
  scholar: ScholarSummary & { verified: boolean };
  listings: Listing[];
}
