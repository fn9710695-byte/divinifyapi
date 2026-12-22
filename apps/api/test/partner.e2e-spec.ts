/**
 * The partner portal flow with AUTO_APPROVE_PARTNERS on (the default on the
 * live site): anyone who signs in with an email can set up a profile, open a
 * store and sell straight away, without waiting for an admin.
 */
process.env.AUTO_APPROVE_PARTNERS = 'true';

import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { createApp } from '../src/bootstrap';
import { applyMigrations } from '../src/db/auto-setup';

let app: INestApplication;
let pool: Pool;
const api = () => request(app.getHttpServer());
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

async function emailLogin(email: string) {
  const r1 = await api().post('/auth/email/request').send({ email }).expect(200);
  const r2 = await api().post('/auth/email/verify').send({ email, code: r1.body.devCode }).expect(200);
  return r2.body.accessToken as string;
}

beforeAll(async () => {
  pool = new Pool({ connectionString: process.env.DATABASE_URL });
  await pool.query('DROP SCHEMA IF EXISTS public CASCADE; DROP SCHEMA IF EXISTS drizzle CASCADE; CREATE SCHEMA public;');
  await applyMigrations(process.env.DATABASE_URL!);
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = moduleRef.createNestApplication({ rawBody: true });
  createApp(app);
  await app.init();
});

afterAll(async () => {
  await app?.close();
  await pool?.end();
});

it('lets any email join as a seller and sell straight away', async () => {
  let token = await emailLogin('new.seller@example.com');
  const profile = await api()
    .post('/scholars/apply')
    .set(auth(token))
    .send({ displayName: 'Noor Attar House', faith: 'ISLAM', roles: ['SELLER'], gender: 'MALE', languages: ['en'], city: 'Hyderabad' })
    .expect(201);
  expect(profile.body.verificationStatus).toBe('APPROVED');

  // The role is read from the database on each request, so the same session can open a store.
  const store = await api().post('/storefronts').set(auth(token)).send({ slug: 'noor-attar', name: 'Noor Attar House' }).expect(201);
  expect(store.body.slug).toBe('noor-attar');

  const live = await api()
    .post('/listings')
    .set(auth(token))
    .send({ type: 'PHYSICAL', title: 'Oud attar 6 ml', pricePaise: 49900, stock: 20, category: 'FRAGRANCE_CARE' })
    .expect(201);
  expect(live.body.status).toBe('LIVE');

  // Wording that promises outcomes still waits for an admin.
  const flagged = await api()
    .post('/listings')
    .set(auth(token))
    .send({ type: 'SERVICE', title: 'Guaranteed cure ruqyah', pricePaise: 100000, durationMinutes: 60 })
    .expect(201);
  expect(flagged.body.status).toBe('PENDING_REVIEW');

  // The public store and shop show the live product.
  const pub = await api().get('/listings').query({ store: 'noor-attar' }).expect(200);
  expect(JSON.stringify(pub.body)).toContain('Oud attar 6 ml');

  token = await emailLogin('NEW.SELLER@example.com');
  const mine = await api().get('/listings/mine').set(auth(token)).expect(200);
  expect(mine.body).toHaveLength(2);
});
