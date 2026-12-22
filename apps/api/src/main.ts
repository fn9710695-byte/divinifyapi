import { serveStartupFailure } from './startup-failure';

async function main() {
  // Everything else is loaded here, inside the try: a missing setting or a
  // database problem is then reported to the website instead of crashing.
  const { autoSetup } = await import('./db/auto-setup');
  // Create tables and load the starter catalogue on a fresh database.
  await autoSetup(process.env.DATABASE_URL);
  const { NestFactory } = await import('@nestjs/core');
  const { AppModule } = await import('./app.module');
  const { createApp } = await import('./bootstrap');
  const app = await NestFactory.create(AppModule, { rawBody: true, abortOnError: false });
  createApp(app);
  const port = Number(process.env.PORT ?? 4000);
  await app.listen(port);
  console.log(`Divinifyy API listening on :${port} (docs at /api/docs)`);
}

main().catch((err) => serveStartupFailure(err, Number(process.env.PORT ?? 4000)));
