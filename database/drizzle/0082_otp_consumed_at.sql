ALTER TABLE "otp_codes" ADD COLUMN IF NOT EXISTS "consumed_at" timestamp with time zone;--> statement-breakpoint
DROP INDEX IF EXISTS "uq_otp_active";--> statement-breakpoint
-- Partial unique index: only one active (unconsumed) OTP per (identifier, type).
-- Uses a boolean column instead of a function call in the predicate to avoid
-- "functions in index predicate must be marked IMMUTABLE" on stricter Postgres.
CREATE UNIQUE INDEX "uq_otp_active" ON "otp_codes" ("identifier", "type") WHERE "consumed_at" IS NULL;
