/**
 * Sets up the database when the API starts, so a new deployment works
 * without anyone running commands:
 *   1. applies any migrations not yet applied (embedded in the code), and
 *   2. loads the starter shop catalogue if there are no listings yet.
 *
 * Safe when several instances start at once: a Postgres advisory lock makes
 * them take turns. Turn off with AUTO_MIGRATE=false or SEED_CATALOGUE=false.
 */
import { Logger } from '@nestjs/common';
import { Client } from 'pg';
import { MIGRATIONS } from './migrations.generated';
import { seedCatalogueIfEmpty } from './seed-catalogue';

const LOCK_ID = 727_401_1; // any constant, shared by all instances
const logger = new Logger('DbSetup');

export async function applyMigrations(databaseUrl: string): Promise<string[]> {
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  const applied: string[] = [];
  try {
    await client.query('SELECT pg_advisory_lock($1)', [LOCK_ID]);
    await client.query(
      'CREATE TABLE IF NOT EXISTS divinifyy_migrations (tag text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())',
    );
    const done = new Set((await client.query<{ tag: string }>('SELECT tag FROM divinifyy_migrations')).rows.map((r) => r.tag));

    // A database set up earlier with `drizzle-kit`/`db:migrate` records its
    // migrations elsewhere; adopt those so they aren't run twice.
    if (done.size === 0) {
      const exists = await client.query<{ t: string | null }>("SELECT to_regclass('drizzle.__drizzle_migrations')::text AS t");
      const n = exists.rows[0].t
        ? Number((await client.query<{ n: string }>('SELECT count(*) AS n FROM drizzle.__drizzle_migrations')).rows[0].n)
        : 0;
      for (const m of MIGRATIONS.slice(0, n)) {
        await client.query('INSERT INTO divinifyy_migrations (tag) VALUES ($1) ON CONFLICT DO NOTHING', [m.tag]);
        done.add(m.tag);
      }
    }

    for (const m of MIGRATIONS) {
      if (done.has(m.tag)) continue;
      await client.query('BEGIN');
      try {
        for (const statement of m.statements) await client.query(statement);
        await client.query('INSERT INTO divinifyy_migrations (tag) VALUES ($1)', [m.tag]);
        await client.query('COMMIT');
        applied.push(m.tag);
      } catch (err) {
        await client.query('ROLLBACK');
        throw new Error(`Migration ${m.tag} failed: ${(err as Error).message}`);
      }
    }
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [LOCK_ID]).catch(() => undefined);
    await client.end();
  }
  return applied;
}

export async function autoSetup(databaseUrl: string | undefined) {
  if (!databaseUrl) return;
  if (process.env.AUTO_MIGRATE !== 'false') {
    const applied = await applyMigrations(databaseUrl);
    if (applied.length) logger.log(`Applied migrations: ${applied.join(', ')}`);
  }
  if (process.env.SEED_CATALOGUE !== 'false') {
    const added = await seedCatalogueIfEmpty(databaseUrl);
    if (added) logger.log(`Loaded the starter catalogue: ${added} listings`);
  }
}
