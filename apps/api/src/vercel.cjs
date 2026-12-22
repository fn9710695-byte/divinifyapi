// Vercel entry point. The build step (pnpm build:vercel) compiles the API and
// bundles it, with every package it uses, into ../bundle/main.cjs, so the
// function needs no node_modules at run time.
require('../bundle/main.cjs');
