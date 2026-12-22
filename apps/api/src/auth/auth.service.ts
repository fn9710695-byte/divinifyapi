import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHmac, randomInt, timingSafeEqual } from 'crypto';
import { and, desc, eq, gte, isNull, sql } from 'drizzle-orm';
import { DomainError, badRequest, forbidden, tooMany, unauthorized, unavailable } from '../common/errors';
import { DB, Database } from '../db/db.module';
import { otpChallenges, users } from '../db/schema';
import { EMAIL_SENDER, EmailSender } from './email';
import { SMS_SENDER, SmsSender } from './sms';

const MAX_OTPS_PER_HOUR = 5;
const MAX_ATTEMPTS = 5;
const PHONE_RE = /^\+[1-9]\d{7,14}$/; // E.164
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Where a sign-in code goes: a phone number or an email address. */
export type Destination = { kind: 'phone'; value: string } | { kind: 'email'; value: string };

export const normaliseEmail = (email: string) => email.trim().toLowerCase();

/**
 * The addresses in ADMIN_EMAILS (or numbers in ADMIN_PHONES). Forgiving about
 * how the list was typed into Vercel: commas, semicolons, spaces or new lines
 * between entries, and stray quotes, all work.
 */
export function listedAdmins(raw: unknown, kind: 'email' | 'phone'): string[] {
  return String(raw ?? '')
    .split(/[,;\s]+/)
    .map((v) => v.replace(/^["'<]+|["'>]+$/g, ''))
    .map((v) => (kind === 'email' ? normaliseEmail(v) : v.trim()))
    .filter(Boolean);
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(SMS_SENDER) private readonly sms: SmsSender,
    @Inject(EMAIL_SENDER) private readonly mail: EmailSender,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  private hash(to: Destination, code: string) {
    return createHmac('sha256', this.config.getOrThrow<string>('JWT_SECRET'))
      .update(`${to.kind}:${to.value}:${code}`)
      .digest('hex');
  }

  private match(to: Destination) {
    return to.kind === 'phone' ? eq(otpChallenges.phone, to.value) : eq(otpChallenges.email, to.value);
  }

  requestOtp(phone: string) {
    if (!PHONE_RE.test(phone)) throw badRequest('Phone must be in international format, e.g. +919876543210');
    return this.request({ kind: 'phone', value: phone });
  }

  requestEmailOtp(email: string) {
    const value = normaliseEmail(email);
    if (!EMAIL_RE.test(value) || value.length > 254) throw badRequest('Enter a valid email address');
    return this.request({ kind: 'email', value });
  }

  verifyOtp(phone: string, code: string) {
    return this.verify({ kind: 'phone', value: phone }, code);
  }

  verifyEmailOtp(email: string, code: string) {
    return this.verify({ kind: 'email', value: normaliseEmail(email) }, code);
  }

  private async request(to: Destination): Promise<{ sent: true; devCode?: string }> {
    const hourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const recent = await this.db
      .select({ id: otpChallenges.id })
      .from(otpChallenges)
      .where(and(this.match(to), gte(otpChallenges.createdAt, hourAgo)));
    if (recent.length >= MAX_OTPS_PER_HOUR) throw tooMany('Too many codes requested; try again later');

    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const ttl = Number(this.config.get('OTP_TTL_SECONDS', 300));
    // Send first, so a code that never left is not counted or left waiting.
    try {
      if (to.kind === 'phone') await this.sms.sendOtp(to.value, code);
      else await this.mail.sendOtp(to.value, code, Math.round(ttl / 60));
    } catch (err) {
      if (err instanceof DomainError) throw err;
      // The provider's own error stays in the server log, not the response.
      this.logger.error(`Could not send ${to.kind === 'email' ? 'an email' : 'an SMS'} code: ${(err as Error).message}`);
      throw unavailable(`We couldn't send the code right now. Please try again in a few minutes.${sendFailureHint(err)}`);
    }

    await this.db.insert(otpChallenges).values({
      phone: to.kind === 'phone' ? to.value : null,
      email: to.kind === 'email' ? to.value : null,
      codeHash: this.hash(to, code),
      expiresAt: new Date(Date.now() + ttl * 1000),
    });

    const dev = this.config.get('OTP_DEV_MODE') === 'true';
    return dev ? { sent: true, devCode: code } : { sent: true };
  }

  private async verify(to: Destination, code: string) {
    const [challenge] = await this.db
      .select()
      .from(otpChallenges)
      .where(and(this.match(to), isNull(otpChallenges.consumedAt)))
      .orderBy(desc(otpChallenges.createdAt))
      .limit(1);

    if (!challenge || challenge.expiresAt < new Date() || challenge.attempts >= MAX_ATTEMPTS) {
      throw unauthorized('Code expired or not found; request a new one');
    }

    const expected = Buffer.from(challenge.codeHash, 'hex');
    const actual = Buffer.from(this.hash(to, code), 'hex');
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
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

    const [user] =
      to.kind === 'phone'
        ? await this.db
            .insert(users)
            .values({ phone: to.value })
            .onConflictDoUpdate({ target: users.phone, set: { updatedAt: new Date() } })
            .returning()
        : await this.db
            .insert(users)
            .values({ email: to.value })
            .onConflictDoUpdate({ target: users.email, set: { updatedAt: new Date() } })
            .returning();

    if (user.blockedAt) throw forbidden('This account has been blocked. Please contact support.');
    const signedIn = (await this.promoteIfListedAdmin(to, user)) ?? user;
    const accessToken = await this.jwt.signAsync({ sub: signedIn.id, roles: signedIn.roles });
    return {
      accessToken,
      user: { id: signedIn.id, phone: signedIn.phone, email: signedIn.email, roles: signedIn.roles },
    };
  }

  /**
   * Emails in ADMIN_EMAILS and numbers in ADMIN_PHONES (comma-separated) get
   * the admin role when they sign in, so the first admin needs no database
   * access. Removing someone from the list does not take the role away.
   */
  private async promoteIfListedAdmin(to: Destination, user: typeof users.$inferSelect) {
    if (user.roles.includes('ADMIN')) return null;
    const key = to.kind === 'email' ? 'ADMIN_EMAILS' : 'ADMIN_PHONES';
    const listed = listedAdmins(this.config.get(key), to.kind);
    if (!listed.includes(to.value)) return null;
    const [promoted] = await this.db
      .update(users)
      .set({
        roles: sql`(SELECT ARRAY(SELECT DISTINCT unnest(${users.roles} || ARRAY['ADMIN']::user_role[])))`,
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id))
      .returning();
    this.logger.log(`Gave the admin role to a listed ${to.kind === 'email' ? 'email' : 'phone'} on sign-in`);
    return promoted;
  }
}

/**
 * A short, safe reason for a failed send, so the person setting up the site
 * can tell what to fix without reading server logs. Never includes secrets.
 */
export function sendFailureHint(err: unknown): string {
  const e = err as { code?: string; responseCode?: number; message?: string; provider?: string };
  const who = e.provider ?? 'Gmail';
  const gmail = who === 'Gmail';
  const text = `${e.code ?? ''} ${e.responseCode ?? ''} ${e.message ?? ''}`;
  if (gmail && /534|Application-specific password required/i.test(text)) {
    return " (Reason: Gmail wants an app password. GMAIL_APP_PASSWORD looks like a normal Gmail password: create an app password at myaccount.google.com/apppasswords.)";
  }
  if (/EAUTH|535|Username and Password not accepted|authentication failed/i.test(text)) {
    return gmail
      ? ' (Reason: Gmail rejected the sign-in. Check GMAIL_USER is the full address and GMAIL_APP_PASSWORD is a current app password from that same account.)'
      : ' (Reason: the email service rejected the login. Check SMTP_USER and SMTP_PASS.)';
  }
  if (/ETIMEDOUT|ECONNECTION|ECONNREFUSED|ENOTFOUND|ESOCKET|timeout/i.test(text)) {
    return ` (Reason: the server couldn't connect to ${who}.${gmail ? '' : ' Check SMTP_HOST and SMTP_PORT.'})`;
  }
  if (/sender|not.*(verified|authori[sz]ed)|from address/i.test(text)) {
    return ` (Reason: ${who} doesn't accept the sender address. Verify EMAIL_FROM with the email service.)`;
  }
  if (/550|552|554|quota|limit|rate/i.test(text)) {
    return ` (Reason: ${who} is refusing to send more emails right now, likely a daily limit.)`;
  }
  if (/EENVELOPE|recipient|invalid.*address/i.test(text)) {
    return ' (Reason: the email address was not accepted.)';
  }
  return '';
}
