-- Fix: allow phone-only OTP customers without an email address
-- 1. Make email nullable (phone-first auth creates users without email)
ALTER TABLE "users" ALTER COLUMN "email" DROP NOT NULL;

-- 2. Drop the old unique index (fails when email IS NULL)
DROP INDEX IF EXISTS "uq_users_email_active";

-- 3. Re-create as a partial unique index: only enforce uniqueness for
--    non-null emails.  Multiple phone-only users (email IS NULL) are allowed.
CREATE UNIQUE INDEX "uq_users_email_active"
  ON "users" ("email")
  WHERE deleted_at IS NULL AND email IS NOT NULL;

-- 4. Ensure the role_id FK is trusted (defensive)
ALTER TABLE "users" ALTER CONSTRAINT "users_role_id_fkey" DEFERRABLE NOT DEFERRABLE;
