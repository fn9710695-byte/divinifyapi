// Environment for end-to-end tests. Uses a separate database that is wiped each run.
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgresql://divinifyy:divinifyy@localhost:5432/divinifyy_test';
process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-tests-0123456789';
process.env.OTP_DEV_MODE = 'true';
process.env.API_PREFIX = '';
process.env.JOBS_SECRET = 'jobs_test_secret';
process.env.RAZORPAY_WEBHOOK_SECRET = 'whsec_test';
process.env.RAZORPAY_KEY_ID = '';
process.env.GOLD_PER_GRAM_PAISE = '760000';
process.env.SILVER_PER_GRAM_PAISE = '9500';
process.env.ADMIN_EMAILS = 'someone@else.test, OWNER@divinifyy.test';
process.env.AUTO_APPROVE_PARTNERS = 'false'; // the main suite checks the review flow; partner.e2e-spec turns it on
