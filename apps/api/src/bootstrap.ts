import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { DomainErrorFilter } from './common/domain-error.filter';

/** Shared app setup, used by main.ts and the end-to-end tests. */
export function createApp(app: INestApplication) {
  // On Vercel the API is served at /api on the same domain as the website,
  // and Vercel passes the full path through, so the API owns the prefix.
  const prefix = process.env.API_PREFIX ?? 'api';
  if (prefix) app.setGlobalPrefix(prefix);
  app.enableCors();
  app.enableShutdownHooks();
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  app.useGlobalFilters(new DomainErrorFilter());

  const docs = new DocumentBuilder()
    .setTitle('Divinifyy API')
    .setDescription('Bookings, storefronts, giving and prayer times')
    .setVersion('0.1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup(prefix ? `${prefix}/docs` : 'docs', app, SwaggerModule.createDocument(app, docs));
  return app;
}
