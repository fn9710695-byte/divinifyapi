/**
 * Netlify Function that serves the whole NestJS API at /api/*.
 *
 * It imports the compiled app from dist (built by `pnpm --filter @divinifyy/api build`)
 * because NestJS relies on decorator metadata that tsc emits and esbuild does not.
 * The Nest app is created once per cold start and reused across requests.
 */
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import serverless from 'serverless-http';
import { AppModule } from '../../dist/app.module';
import { createApp } from '../../dist/bootstrap';
import { autoSetup } from '../../dist/db/auto-setup';

type Handler = (event: unknown, context: unknown) => Promise<unknown>;
let cached: Handler | undefined;

/** Netlify may hand us the rewritten function path; Nest expects the public /api path. */
export function normalisePath(url: string): string {
  const fn = '/.netlify/functions/api';
  if (url === fn || url.startsWith(`${fn}/`) || url.startsWith(`${fn}?`)) {
    return `/api${url.slice(fn.length)}`;
  }
  return url;
}

async function bootstrap(): Promise<Handler> {
  await autoSetup(process.env.DATABASE_URL);
  const app = await NestFactory.create(AppModule, { rawBody: true, logger: ['error', 'warn', 'log'] });
  createApp(app);
  await app.init();
  const express = app.getHttpAdapter().getInstance();
  return serverless(express, {
    request(req: { url: string; rawBody?: Buffer }, event: { body?: string | null; isBase64Encoded?: boolean }) {
      req.url = normalisePath(req.url);
      // Keep the exact bytes Razorpay signed, for webhook signature checks.
      if (event.body) {
        req.rawBody = Buffer.from(event.body, event.isBase64Encoded ? 'base64' : 'utf8');
      }
    },
  }) as Handler;
}

export const handler: Handler = async (event, context) => {
  cached ??= await bootstrap();
  return cached(event, context);
};
