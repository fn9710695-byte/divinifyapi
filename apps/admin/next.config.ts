import type { NextConfig } from 'next';

/**
 * The admin site is its own app, on its own address. It talks to the same
 * API as the main website: every /api request is forwarded to API_ORIGIN
 * (the main site's address, e.g. https://divinifyy.vercel.app), so the
 * browser never calls another domain and no CORS set-up is needed.
 */
const apiOrigin = (process.env.API_ORIGIN ?? 'http://localhost:4000').replace(/\/+$/, '');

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
