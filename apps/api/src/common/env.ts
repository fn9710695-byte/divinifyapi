/** Fails fast at start-up if required configuration is missing. */
export function validateEnv(env: Record<string, unknown>) {
  const required = ['DATABASE_URL', 'JWT_SECRET'];
  const missing = required.filter((k) => !env[k]);
  if (missing.length) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }
  // APP_ENV=production marks the real, public launch. Set it only once Gmail or SMS
  // and Razorpay keys are in place; staging and previews leave it unset.
  const live = env.APP_ENV === 'production';
  if (String(env.JWT_SECRET).length < 32 && live) {
    throw new Error('JWT_SECRET must be at least 32 characters in production');
  }
  if (live && env.OTP_DEV_MODE === 'true') {
    throw new Error('OTP_DEV_MODE must be off in production');
  }
  const sms = env.MSG91_AUTH_KEY && env.MSG91_OTP_TEMPLATE_ID;
  const mail = (env.GMAIL_USER && env.GMAIL_APP_PASSWORD) || (env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS && env.EMAIL_FROM);
  if (live && !sms && !mail) {
    throw new Error('Set up a sign-in method for production: an email service (SMTP_HOST, SMTP_USER, SMTP_PASS, EMAIL_FROM), Gmail (GMAIL_USER, GMAIL_APP_PASSWORD) or MSG91');
  }
  if (live && !env.RAZORPAY_KEY_ID) {
    throw new Error('Razorpay keys are required in production');
  }
  return env;
}
