import { Logger } from '@nestjs/common';
import { unavailable } from '../common/errors';

export const SMS_SENDER = Symbol('SMS_SENDER');

export interface SmsSender {
  sendOtp(phone: string, code: string): Promise<void>;
}

/** Development only: logs the code instead of sending it. */
export class DevSmsSender implements SmsSender {
  private readonly logger = new Logger('DevSms');
  async sendOtp(phone: string, code: string) {
    this.logger.warn(`OTP for ${phone}: ${code}`);
  }
}

/** Used when no SMS provider is configured: phone sign-in is switched off. */
export class DisabledSmsSender implements SmsSender {
  async sendOtp(): Promise<void> {
    throw unavailable('Phone sign-in is not available yet. Please sign in with your email.');
  }
}

/**
 * MSG91 OTP sender. The template must be registered under India's DLT rules
 * before production use.
 */
export class Msg91SmsSender implements SmsSender {
  constructor(
    private readonly authKey: string,
    private readonly templateId: string,
  ) {}

  async sendOtp(phone: string, code: string) {
    const res = await fetch('https://control.msg91.com/api/v5/otp', {
      method: 'POST',
      headers: { authkey: this.authKey, 'content-type': 'application/json' },
      body: JSON.stringify({
        template_id: this.templateId,
        mobile: phone.replace(/^\+/, ''),
        otp: code,
      }),
    });
    if (!res.ok) throw new Error(`MSG91 returned ${res.status}`);
  }
}
