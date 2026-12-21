import { NestFactory } from '@nestjs/core';
import { createApp } from './bootstrap';
import { AppModule } from './app.module';
import { autoSetup } from './db/auto-setup';
import { serveStartupFailure } from './startup-failure';

async function main() {
  // Create tables and load the starter catalogue on a fresh database.
  await autoSetup(process.env.DATABASE_URL);
  const app = await NestFactory.create(AppModule, { rawBody: true, abortOnError: false });
  createApp(app);
  const port = Number(process.env.PORT ?? 4000);
  await app.listen(port);
  console.log(`Divinifyy API listening on :${port} (docs at /api/docs)`);
}

main().catch((err) => serveStartupFailure(err, Number(process.env.PORT ?? 4000)));
