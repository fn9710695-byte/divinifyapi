import type { NextConfig } from 'next';

const config: NextConfig = {
  transpilePackages: ['@divinifyy/shared'],
  output: 'standalone',
};

export default config;
