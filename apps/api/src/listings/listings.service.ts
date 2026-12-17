import { Inject, Injectable } from '@nestjs/common';
import { ListingType } from '@divinifyy/shared';
import { SQL, and, desc, eq, ilike, inArray, or } from 'drizzle-orm';
import { badRequest, forbidden, notFound } from '../common/errors';
import { DB, Database } from '../db/db.module';
import { listings, scholars, storefronts } from '../db/schema';
import { StorefrontsService } from '../storefronts/storefronts.service';

export interface ListingInput {
  type: ListingType;
  title: string;
  description?: string;
  pricePaise: number;
  durationMinutes?: number;
  stock?: number;
}

/**
 * Words that send a listing to manual review regardless. The real list is
 * owned by the Shariah board and kept in configuration; this is a starter set.
 */
const REVIEW_KEYWORDS = ['guaranteed', 'cure', '100% result', 'black magic removal'];

@Injectable()
export class ListingsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly stores: StorefrontsService,
  ) {}

  static validate(input: Partial<ListingInput>) {
    if (input.pricePaise !== undefined && (!Number.isSafeInteger(input.pricePaise) || input.pricePaise <= 0)) {
      throw badRequest('Price must be a positive whole number of paise');
    }
    const timed = input.type === 'SERVICE' || input.type === 'CONSULTATION' || input.type === 'CLASS';
    if (timed && !input.durationMinutes) throw badRequest('Services, consultations and classes need a duration');
    if (input.type === 'PHYSICAL' && input.stock === undefined) throw badRequest('Physical products need a stock count');
    if (input.type !== undefined && input.type !== 'PHYSICAL' && input.stock !== undefined) {
      throw badRequest('Only physical products track stock');
    }
  }

  static needsCloserReview(input: Partial<ListingInput>): string | null {
    const text = `${input.title ?? ''} ${input.description ?? ''}`.toLowerCase();
    const hit = REVIEW_KEYWORDS.find((k) => text.includes(k));
    return hit ? `Contains "${hit}": outcome promises are not allowed` : null;
  }

  /** New listings always start in review; nothing goes live without a check. */
  async create(userId: string, input: ListingInput) {
    ListingsService.validate(input);
    const store = await this.stores.mine(userId);
    const [l] = await this.db
      .insert(listings)
      .values({
        ...input,
        storefrontId: store.id,
        status: 'PENDING_REVIEW',
        reviewNote: ListingsService.needsCloserReview(input),
      })
      .returning();
    return l;
  }

  async update(userId: string, id: string, input: Partial<Omit<ListingInput, 'type'>>) {
    const store = await this.stores.mine(userId);
    const [existing] = await this.db.select().from(listings).where(eq(listings.id, id));
    if (!existing) throw notFound('Listing');
    if (existing.storefrontId !== store.id) throw forbidden('Not your listing');
    ListingsService.validate({ ...input, type: existing.type, stock: input.stock ?? existing.stock ?? undefined });

    // A change to what is sold or its price goes back to review.
    const material = input.title !== undefined || input.description !== undefined || input.pricePaise !== undefined;
    const [l] = await this.db
      .update(listings)
      .set({
        ...input,
        ...(material
          ? { status: 'PENDING_REVIEW' as const, reviewNote: ListingsService.needsCloserReview(input) }
          : {}),
      })
      .where(eq(listings.id, id))
      .returning();
    return l;
  }

  /** Admin adds a product or service to any store; it goes live straight away. */
  async createForStore(storefrontId: string, input: ListingInput) {
    ListingsService.validate(input);
    const [store] = await this.db.select().from(storefronts).where(eq(storefronts.id, storefrontId));
    if (!store) throw notFound('Storefront');
    const [l] = await this.db
      .insert(listings)
      .values({ ...input, storefrontId, status: 'LIVE', reviewNote: 'Added by admin' })
      .returning();
    return l;
  }

  /** All of the signed-in seller's listings, in any status. */
  async mine(userId: string) {
    const store = await this.stores.mine(userId);
    return this.db
      .select()
      .from(listings)
      .where(eq(listings.storefrontId, store.id))
      .orderBy(desc(listings.createdAt));
  }

  /**
   * The public shop: live listings from approved scholars' stores.
   * Defaults to products (digital and physical).
   */
  async catalogue(q: { types?: ListingType[]; search?: string; store?: string }) {
    const types = q.types?.length ? q.types : (['DIGITAL', 'PHYSICAL'] as ListingType[]);
    const where: SQL[] = [
      eq(listings.status, 'LIVE'),
      inArray(listings.type, types),
      eq(scholars.verificationStatus, 'APPROVED'),
    ];
    if (q.store) where.push(eq(storefronts.slug, q.store));
    if (q.search) {
      const term = `%${q.search.replace(/[%_]/g, '')}%`;
      where.push(or(ilike(listings.title, term), ilike(listings.description, term))!);
    }
    const rows = await this.db
      .select({ listing: listings, store: { slug: storefronts.slug, name: storefronts.name } })
      .from(listings)
      .innerJoin(storefronts, eq(storefronts.id, listings.storefrontId))
      .innerJoin(scholars, eq(scholars.id, storefronts.scholarId))
      .where(and(...where))
      .orderBy(desc(listings.createdAt))
      .limit(100);
    return rows.map((r) => ({ ...r.listing, store: r.store }));
  }

  async publicGet(id: string) {
    const [l] = await this.db
      .select()
      .from(listings)
      .where(and(eq(listings.id, id), eq(listings.status, 'LIVE')));
    if (!l) throw notFound('Listing');
    return l;
  }

  async getWithStore(id: string) {
    const [row] = await this.db
      .select({ listing: listings, store: storefronts })
      .from(listings)
      .innerJoin(storefronts, eq(storefronts.id, listings.storefrontId))
      .where(eq(listings.id, id));
    if (!row) throw notFound('Listing');
    return row;
  }

  async pendingReview() {
    return this.db.select().from(listings).where(eq(listings.status, 'PENDING_REVIEW'));
  }

  async review(id: string, approve: boolean, note?: string) {
    const [l] = await this.db
      .update(listings)
      .set({ status: approve ? 'LIVE' : 'REJECTED', reviewNote: note ?? null })
      .where(eq(listings.id, id))
      .returning();
    if (!l) throw notFound('Listing');
    return l;
  }
}
