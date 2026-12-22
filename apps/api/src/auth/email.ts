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

const clean = (v: string) => v.trim().replace(/^['"]+|['"]+$/g, '').trim();

export interface SmtpSettings {
  /** Shown in messages about failures, e.g. "Gmail" or "the email service". */
  label: string;
  host: string;
  port: number;
  user: string;
  pass: string;
  /** The address the codes come from; must be allowed by the provider. */
  from: string;
  fromName: string;
}

/**
 * Sends sign-in codes over SMTP. Works with any email service that offers
 * SMTP (Brevo, Mailjet, Resend, Zoho, Amazon SES) and with Gmail using an app
 * password.
 */
export class SmtpEmailSender implements EmailSender {
  private readonly transport: Transporter;
  private readonly from: string;
  readonly label: string;

  constructor(private readonly settings: SmtpSettings) {
    this.label = settings.label;
    this.from = clean(settings.from);
    this.transport = createTransport({
      host: clean(settings.host),
      port: settings.port,
      secure: settings.port === 465, // 587 and 2525 upgrade to TLS after connecting
      requireTLS: settings.port !== 465,
      auth: { user: clean(settings.user), pass: clean(settings.pass) },
      // Fail fast inside a serverless function instead of hanging.
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });
  }

  async sendOtp(email: string, code: string, ttlMinutes: number) {
    const name = this.settings.fromName;
    try {
      await this.transport.sendMail({
        from: { name, address: this.from },
        to: email,
        subject: `${code} is your ${name} sign-in code`,
        text:
          `Assalamu alaikum,\n\nYour ${name} sign-in code is ${code}.\n` +
          `It expires in ${ttlMinutes} minutes. Don't share it with anyone.\n\n` +
          `If you didn't ask for this code, you can ignore this email.`,
        html:
          `<p>Assalamu alaikum,</p>` +
          `<p>Your ${name} sign-in code is</p>` +
          `<p style="font-size:28px;font-weight:700;letter-spacing:6px;margin:8px 0">${code}</p>` +
          `<p>It expires in ${ttlMinutes} minutes. Don't share it with anyone.</p>` +
          `<p style="color:#666">If you didn't ask for this code, you can ignore this email.</p>`,
      });
    } catch (err) {
      // Lets the error message name the right service.
      throw Object.assign(err as Error, { provider: this.label });
    }
  }
}

/** Gmail or Google Workspace with an app password (not the account password). */
export const gmailSettings = (user: string, appPassword: string, fromName: string): SmtpSettings => ({
  label: 'Gmail',
  host: 'smtp.gmail.com',
  port: 465,
  user,
  pass: clean(appPassword).replace(/\s+/g, ''),
  from: user,
  fromName,
});
