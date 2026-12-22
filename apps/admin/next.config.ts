import type { NextConfig } from 'next';

/**
 * The admin site is its own app, on its own address. It talks to the same
 * API as the main website: every /api request is forwarded to API_ORIGIN
 * (the main site's address, e.g. https://divinifyy.vercel.app), so the
 * browser never calls another domain and no CORS set-up is needed.
 */
/** The live main site, used on Vercel when API_ORIGIN isn't set (or points at this machine). */
const LIVE_API = 'https://divinifyapi-3nm2.vercel.app';

function readApiOrigin(): string {
  const raw = (process.env.API_ORIGIN ?? '').trim().replace(/^["']|["']$/g, '');
  const local = /^(https?:\/\/)?(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(:\d+)?/i.test(raw);
  if (!raw || (local && process.env.VERCEL)) {
    if (process.env.VERCEL) {
      console.warn(`API_ORIGIN is ${raw ? 'a local address' : 'not set'}; using ${LIVE_API}`);
      return LIVE_API;
    }
    return 'http://localhost:4000';
  }
  // Accept "site.vercel.app", "https://site.vercel.app/", or ".../api" alike.
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  return withScheme.replace(/\/+$/, '').replace(/\/api$/i, '');
}
const apiOrigin = readApiOrigin();

const config: NextConfig = {
  transpilePackages: ['@divinifyy/shared'],
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${apiOrigin}/api/:path*` }];
  },
  async headers() {
    // Keep the admin site out of search engines and other sites' frames.
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'same-origin' },
        ],
      },
    ];
  },
};

export default config;
