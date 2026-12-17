import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHmac, randomInt, timingSafeEqual } from 'crypto';
import { and, desc, eq, gte, isNull } from 'drizzle-orm';
import { badRequest, tooMany, unauthorized } from '../common/errors';
import { DB, Database } from '../db/db.module';
import { otpChallenges, users } from '../db/schema';
import { SMS_SENDER, SmsSender } from './sms';

const MAX_OTPS_PER_HOUR = 5;
const MAX_ATTEMPTS = 5;
const PHONE_RE = /^\+[1-9]\d{7,14}$/; // E.164

@Injectable()
export class AuthService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(SMS_SENDER) private readonly sms: SmsSender,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  private hash(phone: string, code: string) {
    return createHmac('sha256', this.config.getOrThrow<string>('JWT_SECRET'))
      .update(`${phone}:${code}`)
      .digest('hex');
  }

  async requestOtp(phone: string): Promise<{ sent: true; devCode?: string }> {
    if (!PHONE_RE.test(phone)) throw badRequest('Phone must be in international format, e.g. +919876543210');

    const hourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const recent = await this.db
      .select({ id: otpChallenges.id })
      .from(otpChallenges)
      .where(and(eq(otpChallenges.phone, phone), gte(otpChallenges.createdAt, hourAgo)));
    if (recent.length >= MAX_OTPS_PER_HOUR) throw tooMany('Too many codes requested; try again later');

    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const ttl = Number(this.config.get('OTP_TTL_SECONDS', 300));
    await this.db.insert(otpChallenges).values({
      phone,
      codeHash: this.hash(phone, code),
      expiresAt: new Date(Date.now() + ttl * 1000),
    });
    await this.sms.sendOtp(phone, code);

    const dev = this.config.get('OTP_DEV_MODE') === 'true';
    return dev ? { sent: true, devCode: code } : { sent: true };
  }

  async verifyOtp(phone: string, code: string) {
    const [challenge] = await this.db
      .select()
      .from(otpChallenges)
      .where(and(eq(otpChallenges.phone, phone), isNull(otpChallenges.consumedAt)))
      .orderBy(desc(otpChallenges.createdAt))
      .limit(1);

    if (!challenge || challenge.expiresAt < new Date() || challenge.attempts >= MAX_ATTEMPTS) {
      throw unauthorized('Code expired or not found; request a new one');
    }

    const expected = Buffer.from(challenge.codeHash, 'hex');
    const actual = Buffer.from(this.hash(phone, code), 'hex');
    if (!timingSafeEqual(expected, actual)) {
      await this.db
        .update(otpChallenges)
        .set({ attempts: challenge.attempts + 1 })
        .where(eq(otpChallenges.id, challenge.id));
      throw unauthorized('Incorrect code');
    }

    await this.db
      .update(otpChallenges)
      .set({ consumedAt: new Date() })
      .where(eq(otpChallenges.id, challenge.id));

    const [user] = await this.db
      .insert(users)
      .values({ phone })
      .onConflictDoUpdate({ target: users.phone, set: { updatedAt: new Date() } })
      .returning();

    const accessToken = await this.jwt.signAsync({ sub: user.id, roles: user.roles });
    return { accessToken, user: { id: user.id, phone: user.phone, roles: user.roles } };
  }
}
