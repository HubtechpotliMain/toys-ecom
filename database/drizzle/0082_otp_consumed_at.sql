ALTER TABLE "otp_codes" ADD COLUMN IF NOT EXISTS "consumed_at" timestamp with time zone;--> statement-breakpoint
DROP INDEX IF EXISTS "uq_otp_active";--> statement-breakpoint
CREATE UNIQUE INDEX "uq_otp_active" ON "otp_codes" ("identifier", "type") WHERE ("consumed_at" IS NULL AND "expires_at" > now());
