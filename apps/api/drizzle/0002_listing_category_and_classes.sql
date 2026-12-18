ALTER TABLE "listings" ADD COLUMN "category" text;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "class_schedule" jsonb;--> statement-breakpoint
CREATE INDEX "listing_category_idx" ON "listings" USING btree ("category","status");