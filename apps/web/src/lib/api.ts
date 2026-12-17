export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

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
  const res = await fetch(`${API_URL}${path}`, {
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
