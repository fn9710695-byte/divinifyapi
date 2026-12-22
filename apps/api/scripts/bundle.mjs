// Bundles the compiled API (dist/ by default, or the folder given as the first
// argument; tsc output keeps the decorator metadata Nest needs) and every package it uses into ONE file, bundle/main.cjs. Hosts such
// as Vercel then need no node_modules at run time, so no package can go
// missing when they pack the function.
import { build } from 'esbuild';

// Optional packages that Nest, pg and others load only if installed. They are
// not installed here, so leave them out of the bundle; their loaders handle
// the "not found" case.
const optional = [
  '@nestjs/microservices',
  '@nestjs/microservices/*',
  '@nestjs/websockets',
  '@nestjs/websockets/*',
  '@fastify/static',
  '@fastify/view',
  'class-transformer/storage',
  'pg-native',
  'cache-manager',
];

await build({
  entryPoints: [process.argv[2] ?? 'dist/main.js'],
  outfile: 'bundle/main.cjs',
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  keepNames: true, // Nest reads class names for its logs and some tokens
  minify: false,
  sourcemap: false,
  legalComments: 'none',
  external: optional,
  logLevel: 'warning',
});
console.log('Bundled the API into bundle/main.cjs');
