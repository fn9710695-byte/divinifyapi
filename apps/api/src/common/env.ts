/** Fails fast at start-up if required configuration is missing. */
export function validateEnv(env: Record<string, unknown>) {
  const required = ['DATABASE_URL', 'JWT_SECRET'];
  const missing = required.filter((k) => !env[k]);
  if (missing.length) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }
  if (String(env.JWT_SECRET).length < 32 && env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET must be at least 32 characters in production');
  }
  if (env.NODE_ENV === 'production' && env.OTP_DEV_MODE === 'true') {
    throw new Error('OTP_DEV_MODE must be off in production');
  }
  return env;
}
