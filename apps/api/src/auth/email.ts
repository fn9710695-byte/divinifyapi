import { Logger } from '@nestjs/common';
import { createTransport, Transporter } from 'nodemailer';
import { unavailable } from '../common/errors';

export const EMAIL_SENDER = Symbol('EMAIL_SENDER');

export interface EmailSender {
  sendOtp(email: string, code: string, ttlMinutes: number): Promise<void>;
}

/** Development only: logs the code instead of sending it. */
export class DevEmailSender implements EmailSender {
  private readonly logger = new Logger('DevEmail');
  async sendOtp(email: string, code: string) {
    this.logger.warn(`Email OTP for ${email}: ${code}`);
  }
}

/** Used when no mail account is configured: email sign-in is switched off. */
export class DisabledEmailSender implements EmailSender {
  async sendOtp(): Promise<void> {
    throw unavailable('Email sign-in is not available yet.');
  }
}

/**
 * Sends sign-in codes from a Gmail or Google Workspace account over SMTP,
 * using an app password (not the account's real password). Free, but Google
 * caps how many messages one account may send a day, so move to a
 * transactional email service as sign-ins grow.
 */
export class GmailEmailSender implements EmailSender {
  private readonly transport: Transporter;

  private readonly user: string;

  constructor(user: string, appPassword: string, private readonly fromName: string) {
    // Forgive copy-paste slips: surrounding quotes, spaces and line breaks.
    const clean = (v: string) => v.trim().replace(/^['"]+|['"]+$/g, '').trim();
    this.user = clean(user);
    this.transport = createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: { user: this.user, pass: clean(appPassword).replace(/\s+/g, '') },
      // Fail fast inside a serverless function instead of hanging.
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });
  }

  async sendOtp(email: string, code: string, ttlMinutes: number) {
    await this.transport.sendMail({
      from: { name: this.fromName, address: this.user },
      to: email,
      subject: `${code} is your ${this.fromName} sign-in code`,
      text:
        `Assalamu alaikum,\n\nYour ${this.fromName} sign-in code is ${code}.\n` +
        `It expires in ${ttlMinutes} minutes. Don't share it with anyone.\n\n` +
        `If you didn't ask for this code, you can ignore this email.`,
      html:
        `<p>Assalamu alaikum,</p>` +
        `<p>Your ${this.fromName} sign-in code is</p>` +
        `<p style="font-size:28px;font-weight:700;letter-spacing:6px;margin:8px 0">${code}</p>` +
        `<p>It expires in ${ttlMinutes} minutes. Don't share it with anyone.</p>` +
        `<p style="color:#666">If you didn't ask for this code, you can ignore this email.</p>`,
    });
  }
}
