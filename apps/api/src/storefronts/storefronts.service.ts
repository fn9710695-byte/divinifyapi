import { Inject, Injectable } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { PG, badRequest, conflict, notFound, pgCode } from '../common/errors';
import { DB, Database } from '../db/db.module';
import { follows, listings, scholars, storefronts } from '../db/schema';
import { ScholarsService } from '../scholars/scholars.service';

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const RESERVED = new Set(['admin', 'api', 'zakat', 'login', 'settings', 'divinifyy', 'support']);

export interface StorefrontInput {
  slug: string;
  name: string;
  tagline?: string;
  about?: string;
}

@Injectable()
export class StorefrontsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly scholarsService: ScholarsService,
  ) {}

  static validateSlug(slug: string) {
    if (slug.length < 3 || slug.length > 60 || !SLUG_RE.test(slug)) {
      throw badRequest('Store address must be 3-60 lowercase letters, numbers and single hyphens');
    }
    if (RESERVED.has(slug)) throw badRequest('That store address is reserved');
  }

  /** Only approved scholars can open a store, one store each. */
  async create(userId: string, input: StorefrontInput) {
    StorefrontsService.validateSlug(input.slug);
    const scholar = await this.scholarsService.requireApprovedByUser(userId);
    try {
      const [store] = await this.db
        .insert(storefronts)
        .values({ ...input, scholarId: scholar.id })
        .returning();
      return store;
    } catch (err) {
      if (pgCode(err) === PG.UNIQUE_VIOLATION) {
        throw conflict('That store address is taken, or you already have a store');
      }
      throw err;
    }
  }

  async mine(userId: string) {
    const scholar = await this.scholarsService.requireApprovedByUser(userId);
    const [store] = await this.db.select().from(storefronts).where(eq(storefronts.scholarId, scholar.id));
    if (!store) throw notFound('Storefront');
    return store;
  }

  async update(userId: string, input: Partial<Omit<StorefrontInput, 'slug'>>) {
    const store = await this.mine(userId);
    const [updated] = await this.db
      .update(storefronts)
      .set(input)
      .where(eq(storefronts.id, store.id))
      .returning();
    return updated;
  }

  /** Public storefront page: store, scholar summary, live listings, follower count. */
  async publicBySlug(slug: string) {
    const [row] = await this.db
      .select({ store: storefronts, scholar: scholars })
      .from(storefronts)
      .innerJoin(scholars, eq(scholars.id, storefronts.scholarId))
      .where(and(eq(storefronts.slug, slug), eq(scholars.verificationStatus, 'APPROVED')));
    if (!row) throw notFound('Storefront');

    const live = await this.db
      .select()
      .from(listings)
      .where(and(eq(listings.storefrontId, row.store.id), eq(listings.status, 'LIVE')));
    const [{ count }] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(follows)
      .where(eq(follows.storefrontId, row.store.id));

    const s = row.scholar;
    return {
      id: row.store.id,
      slug: row.store.slug,
      name: row.store.name,
      tagline: row.store.tagline,
      about: row.store.about,
      followers: count,
      scholar: {
        id: s.id,
        displayName: s.displayName,
        faith: s.faith,
        school: s.school,
        roles: s.roles,
        languages: s.languages,
        city: s.city,
        verified: true,
      },
      listings: live,
    };
  }

  async follow(userId: string, slug: string) {
    const [store] = await this.db.select().from(storefronts).where(eq(storefronts.slug, slug));
    if (!store) throw notFound('Storefront');
    await this.db.insert(follows).values({ storefrontId: store.id, userId }).onConflictDoNothing();
    return { following: true };
  }
}
