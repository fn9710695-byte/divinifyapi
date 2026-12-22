import { Inject, Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Faith, School, ScholarRole, autoApprovePartners } from '@divinifyy/shared';
import { SQL, and, arrayContains, eq, or, sql } from 'drizzle-orm';
import { PG, badRequest, conflict, notFound, pgCode } from '../common/errors';
import { DB, Database } from '../db/db.module';
import { scholars, storefronts, users } from '../db/schema';
import { validateSlug } from '../storefronts/slug';

export interface ApplyInput {
  displayName: string;
  faith: Faith;
  school?: School;
  roles: ScholarRole[];
  gender: 'FEMALE' | 'MALE';
  languages: string[];
  city: string;
  latitude?: number;
  longitude?: number;
  homeVisitsAllowed?: boolean;
  bio?: string;
}

export interface AdminCreateInput extends ApplyInput {
  /** E.164 phone and/or email; at least one. They sign in with it by OTP. */
  phone?: string;
  email?: string;
  policeVerified?: boolean;
  /** Optionally open their storefront at the same time. */
  store?: { slug: string; name: string; tagline?: string };
}

export interface SearchInput {
  faith?: Faith;
  school?: School;
  city?: string;
  language?: string;
  gender?: 'FEMALE' | 'MALE';
  role?: ScholarRole;
}

/** Fields safe to show the public. KYC details never leave this module. */
const publicColumns = {
  id: scholars.id,
  displayName: scholars.displayName,
  faith: scholars.faith,
  school: scholars.school,
  roles: scholars.roles,
  gender: scholars.gender,
  languages: scholars.languages,
  city: scholars.city,
  homeVisitsAllowed: scholars.homeVisitsAllowed,
  reliabilityScore: scholars.reliabilityScore,
  bio: scholars.bio,
};

@Injectable()
export class ScholarsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Optional() private readonly config?: ConfigService,
  ) {}

  /**
   * Join as a seller, teacher, hafiz or scholar. With AUTO_APPROVE_PARTNERS on
   * (the default) the profile is approved at once and the account gets the
   * scholar role, so the partner can open a store straight away.
   */
  async apply(userId: string, input: ApplyInput) {
    const auto = autoApprovePartners(this.config?.get('AUTO_APPROVE_PARTNERS'));
    try {
      return await this.db.transaction(async (tx) => {
        const [s] = await tx
          .insert(scholars)
          .values({ ...input, userId, verificationStatus: auto ? 'APPROVED' : 'PENDING' })
          .returning();
        if (auto) {
          await tx
            .update(users)
            .set({ roles: sql`(SELECT ARRAY(SELECT DISTINCT unnest(${users.roles} || ARRAY['SCHOLAR']::user_role[])))`, updatedAt: new Date() })
            .where(eq(users.id, userId));
        }
        return s;
      });
    } catch (err) {
      if (pgCode(err) === PG.UNIQUE_VIOLATION) throw conflict('You have already applied');
      throw err;
    }
  }

  /**
   * Admin adds a hafiz, imam or other scholar directly, already approved.
   * Creates the user account for their phone if it doesn't exist yet.
   */
  async createByAdmin(input: AdminCreateInput) {
    const { phone, store, policeVerified, ...rest } = input;
    const { email: rawEmail, ...profile } = rest;
    const email = rawEmail ? rawEmail.trim().toLowerCase() : undefined;
    if (!phone && !email) throw badRequest('Give the scholar a phone number or an email address to sign in with');
    if (phone && !/^\+[1-9]\d{7,14}$/.test(phone)) throw badRequest('Phone must be in international format, e.g. +919876543210');
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw badRequest('Enter a valid email address');
    if (store) validateSlug(store.slug);

    return this.db.transaction(async (tx) => {
      // Reuse the account if they have already signed in with this phone or email.
      const found = await tx
        .select()
        .from(users)
        .where(or(phone ? eq(users.phone, phone) : sql`false`, email ? eq(users.email, email) : sql`false`));
      if (found.length > 1) throw conflict('That phone number and email belong to two different accounts');

      let user;
      try {
        [user] = found.length
          ? await tx
              .update(users)
              .set({
                phone: found[0].phone ?? phone ?? null,
                email: found[0].email ?? email ?? null,
                roles: sql`(SELECT ARRAY(SELECT DISTINCT unnest(${users.roles} || ARRAY['SCHOLAR']::user_role[])))`,
                updatedAt: new Date(),
              })
              .where(eq(users.id, found[0].id))
              .returning()
          : await tx
              .insert(users)
              .values({ phone: phone ?? null, email: email ?? null, name: profile.displayName, roles: ['CUSTOMER', 'SCHOLAR'] })
              .returning();
      } catch (err) {
        if (pgCode(err) === PG.UNIQUE_VIOLATION) throw conflict('That phone number or email is already used by another account');
        throw err;
      }

      let scholar;
      try {
        [scholar] = await tx
          .insert(scholars)
          .values({
            ...profile,
            userId: user.id,
            verificationStatus: 'APPROVED',
            verifiedAt: new Date(),
            policeVerified: policeVerified ?? false,
          })
          .returning();
      } catch (err) {
        if (pgCode(err) === PG.UNIQUE_VIOLATION) throw conflict('This person already has a scholar profile');
        throw err;
      }

      let storefront = null;
      if (store) {
        try {
          [storefront] = await tx
            .insert(storefronts)
            .values({ ...store, scholarId: scholar.id })
            .returning();
        } catch (err) {
          if (pgCode(err) === PG.UNIQUE_VIOLATION) throw conflict('That store address is taken');
          throw err;
        }
      }
      return { scholar, storefront };
    });
  }

  async byUser(userId: string) {
    const [s] = await this.db.select().from(scholars).where(eq(scholars.userId, userId));
    return s;
  }

  async requireApprovedByUser(userId: string) {
    const s = await this.byUser(userId);
    if (!s || s.verificationStatus !== 'APPROVED') throw notFound('Approved scholar profile');
    return s;
  }

  /** Public search: approved scholars only. */
  async search(q: SearchInput) {
    const where: SQL[] = [eq(scholars.verificationStatus, 'APPROVED')];
    if (q.faith) where.push(eq(scholars.faith, q.faith));
    if (q.school) where.push(eq(scholars.school, q.school));
    if (q.city) where.push(sql`lower(${scholars.city}) = lower(${q.city})`);
    if (q.gender) where.push(eq(scholars.gender, q.gender));
    if (q.language) where.push(arrayContains(scholars.languages, [q.language]));
    if (q.role) where.push(arrayContains(scholars.roles, [q.role]));

    return this.db
      .select(publicColumns)
      .from(scholars)
      .where(and(...where))
      .orderBy(sql`${scholars.reliabilityScore} DESC`)
      .limit(50);
  }

  async publicProfile(id: string) {
    const [s] = await this.db
      .select(publicColumns)
      .from(scholars)
      .where(and(eq(scholars.id, id), eq(scholars.verificationStatus, 'APPROVED')));
    if (!s) throw notFound('Scholar');
    return s;
  }

  async listByStatus(status: 'PENDING' | 'IN_REVIEW' | 'APPROVED' | 'REJECTED' | 'SUSPENDED') {
    return this.db.select().from(scholars).where(eq(scholars.verificationStatus, status));
  }

  /** Review decision by an admin or a reviewer from the scholar's own school. */
  async decide(id: string, decision: 'APPROVE' | 'REJECT' | 'SUSPEND', policeVerified?: boolean) {
    return this.db.transaction(async (tx) => {
      const status =
        decision === 'APPROVE' ? 'APPROVED' : decision === 'REJECT' ? 'REJECTED' : 'SUSPENDED';
      const [s] = await tx
        .update(scholars)
        .set({
          verificationStatus: status,
          verifiedAt: decision === 'APPROVE' ? new Date() : null,
          ...(policeVerified !== undefined ? { policeVerified } : {}),
        })
        .where(eq(scholars.id, id))
        .returning();
      if (!s) throw notFound('Scholar');

      if (decision === 'APPROVE') {
        await tx
          .update(users)
          .set({
            roles: sql`(SELECT ARRAY(SELECT DISTINCT unnest(${users.roles} || ARRAY['SCHOLAR']::user_role[])))`,
          })
          .where(eq(users.id, s.userId));
      }
      return s;
    });
  }
}
