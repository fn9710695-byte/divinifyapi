/** Fails fast at start-up if required configuration is missing. */
export function validateEnv(env: Record<string, unknown>) {
  const required = ['DATABASE_URL', 'JWT_SECRET'];
  const missing = required.filter((k) => !env[k]);
  if (missing.length) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }
  // APP_ENV=production marks the real, public launch. Set it only once SMS
  // and Razorpay keys are in place; staging and previews leave it unset.
  const live = env.APP_ENV === 'production';
  if (String(env.JWT_SECRET).length < 32 && live) {
    throw new Error('JWT_SECRET must be at least 32 characters in production');
  }
  if (live && env.OTP_DEV_MODE === 'true') {
    throw new Error('OTP_DEV_MODE must be off in production');
  }
  if (live && !env.RAZORPAY_KEY_ID) {
    throw new Error('Razorpay keys are required in production');
  }
  return env;
}
