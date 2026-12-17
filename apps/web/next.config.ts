import type { NextConfig } from 'next';

// On Vercel and Netlify, /api is routed to the API by the platform before Next
// sees it. Locally, proxy /api to the API dev server so the browser can use
// the same relative URLs as in production.
const onPlatform = Boolean(process.env.VERCEL || process.env.NETLIFY);
const localApi = process.env.LOCAL_API_URL ?? 'http://localhost:4000';

const config: NextConfig = {
  transpilePackages: ['@divinifyy/shared'],
  output: 'standalone',
  async rewrites() {
    return onPlatform ? [] : [{ source: '/api/:path*', destination: `${localApi}/api/:path*` }];
  },
};

export default config;
