import type { NextConfig } from 'next';

/**
 * The admin site is its own app, on its own address. It talks to the same
 * API as the main website: every /api request is forwarded to API_ORIGIN
 * (the main site's address, e.g. https://divinifyy.vercel.app), so the
 * browser never calls another domain and no CORS set-up is needed.
 */
function readApiOrigin(): string {
  const raw = (process.env.API_ORIGIN ?? '').trim().replace(/^["']|["']$/g, '');
  if (!raw) {
    if (process.env.VERCEL) {
      throw new Error(
        'API_ORIGIN is not set. In Vercel, open this admin project > Settings > Environment Variables, ' +
          'add API_ORIGIN = your main site address (for example https://divinifyapi-3nm2.vercel.app), then redeploy.',
      );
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
