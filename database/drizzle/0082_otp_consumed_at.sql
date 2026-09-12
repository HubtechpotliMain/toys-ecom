ALTER TABLE "otp_codes" ADD COLUMN IF NOT EXISTS "consumed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "otp_codes" ADD COLUMN IF NOT EXISTS "max_attempts" varchar(3) NOT NULL DEFAULT '5';--> statement-breakpoint
DROP INDEX IF EXISTS "uq_otp_active";--> statement-breakpoint
-- Partial unique index: only one active (unconsumed) OTP per (identifier, type).
-- Uses only immutable column references in the predicate to avoid
-- "functions in index predicate must be marked IMMUTABLE" on stricter Postgres.
CREATE UNIQUE INDEX "uq_otp_active" ON "otp_codes" ("identifier", "type") WHERE "consumed_at" IS NULL;
