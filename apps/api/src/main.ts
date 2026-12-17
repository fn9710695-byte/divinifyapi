import { NestFactory } from '@nestjs/core';
import { createApp } from './bootstrap';
import { AppModule } from './app.module';

async function main() {
  const app = await NestFactory.create(AppModule, { rawBody: true });
  createApp(app);
  const port = Number(process.env.PORT ?? 4000);
  await app.listen(port);
  console.log(`Divinifyy API listening on :${port} (docs at /api/docs)`);
}

main();
