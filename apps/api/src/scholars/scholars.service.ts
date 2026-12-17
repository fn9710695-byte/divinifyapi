import { Inject, Injectable } from '@nestjs/common';
import { Faith, School, ScholarRole } from '@divinifyy/shared';
import { SQL, and, arrayContains, eq, sql } from 'drizzle-orm';
import { PG, conflict, notFound, pgCode } from '../common/errors';
import { DB, Database } from '../db/db.module';
import { scholars, users } from '../db/schema';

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
  constructor(@Inject(DB) private readonly db: Database) {}

  async apply(userId: string, input: ApplyInput) {
    try {
      const [s] = await this.db
        .insert(scholars)
        .values({ ...input, userId, verificationStatus: 'PENDING' })
        .returning();
      return s;
    } catch (err) {
      if (pgCode(err) === PG.UNIQUE_VIOLATION) throw conflict('You have already applied');
      throw err;
    }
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
