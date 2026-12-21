-- Email sign-in: a user can now sign in with a phone number, an email address
-- or both. Codes go to whichever one they used.
ALTER TABLE "otp_challenges" ALTER COLUMN "phone" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "phone" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "otp_challenges" ADD COLUMN "email" text;--> statement-breakpoint
CREATE INDEX "otp_email_created_idx" ON "otp_challenges" USING btree ("email","created_at");--> statement-breakpoint
-- Emails become sign-in names, so store them lower-case and blank out empties.
UPDATE "users" SET "email" = NULLIF(lower(btrim("email")), '');--> statement-breakpoint
-- An address held by two accounts can't sign in to either: keep it on the
-- oldest account and clear it from the others.
UPDATE "users" u SET "email" = NULL
  WHERE u."email" IS NOT NULL
    AND EXISTS (SELECT 1 FROM "users" o WHERE o."email" = u."email"
                AND (o."created_at", o."id") < (u."created_at", u."id"));--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_email_unique" UNIQUE("email");--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_phone_or_email" CHECK ("phone" IS NOT NULL OR "email" IS NOT NULL);--> statement-breakpoint
ALTER TABLE "otp_challenges" ADD CONSTRAINT "otp_one_destination" CHECK (("phone" IS NULL) <> ("email" IS NULL));
