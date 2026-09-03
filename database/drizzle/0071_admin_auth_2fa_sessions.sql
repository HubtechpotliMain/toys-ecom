-- Enterprise admin authentication: mandatory TOTP 2FA, invitations, password
-- recovery, long-lived rotating device sessions, and an append-only audit trail.
--
-- Every statement is additive and idempotent. No existing column is dropped or
-- retyped, so a rollback to the previous application build keeps working
-- against this schema (the new columns are simply ignored).

-- ─────────────────────────────────────────────────────────────────────────────
-- admin_users: explicit lifecycle state, 2FA enrolment, privilege versioning
-- ─────────────────────────────────────────────────────────────────────────────

ALTER TABLE "admin_users" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'active' NOT NULL;
ALTER TABLE "admin_users" ADD COLUMN IF NOT EXISTS "two_factor_status" varchar(20) DEFAULT 'required' NOT NULL;
ALTER TABLE "admin_users" ADD COLUMN IF NOT EXISTS "totp_secret" text;
ALTER TABLE "admin_users" ADD COLUMN IF NOT EXISTS "totp_enrolled_at" timestamptz;
ALTER TABLE "admin_users" ADD COLUMN IF NOT EXISTS "password_changed_at" timestamptz;
ALTER TABLE "admin_users" ADD COLUMN IF NOT EXISTS "security_version" integer DEFAULT 1 NOT NULL;

-- Backfill `status` from the legacy `is_active` flag so existing accounts land
-- in the right state rather than all defaulting to 'active'. Runs once: the
-- guard makes a re-run a no-op.
UPDATE "admin_users"
   SET "status" = CASE WHEN "is_active" THEN 'active' ELSE 'disabled' END
 WHERE "status" IS NULL OR ("status" = 'active' AND "is_active" = false);

-- Existing admins keep their password and their sessions, but are marked as
-- owing a 2FA enrolment. They are NOT locked out: the next login verifies the
-- password and then routes them into mandatory enrolment (see §42 of the
-- specification — no invisible permanent bypass, and the pending state is
-- explicit and auditable).
UPDATE "admin_users" SET "two_factor_status" = 'required' WHERE "totp_secret" IS NULL;

-- Seed `password_changed_at` from row creation so password-age reporting has a
-- floor instead of NULL for pre-existing accounts.
UPDATE "admin_users" SET "password_changed_at" = "created_at" WHERE "password_changed_at" IS NULL;

CREATE INDEX IF NOT EXISTS "idx_admin_users_status" ON "admin_users" ("status");

-- ─────────────────────────────────────────────────────────────────────────────
-- admin_sessions: rotation, activity, device labels, revoke reasons
-- ─────────────────────────────────────────────────────────────────────────────

ALTER TABLE "admin_sessions" ADD COLUMN IF NOT EXISTS "prev_token_hash" varchar(255);
ALTER TABLE "admin_sessions" ADD COLUMN IF NOT EXISTS "rotated_at" timestamptz;
ALTER TABLE "admin_sessions" ADD COLUMN IF NOT EXISTS "client_name" varchar(80);
ALTER TABLE "admin_sessions" ADD COLUMN IF NOT EXISTS "client_os" varchar(80);
ALTER TABLE "admin_sessions" ADD COLUMN IF NOT EXISTS "device_label" varchar(120);
ALTER TABLE "admin_sessions" ADD COLUMN IF NOT EXISTS "last_activity_at" timestamptz DEFAULT now() NOT NULL;
ALTER TABLE "admin_sessions" ADD COLUMN IF NOT EXISTS "mfa_verified_at" timestamptz;
ALTER TABLE "admin_sessions" ADD COLUMN IF NOT EXISTS "step_up_verified_at" timestamptz;
ALTER TABLE "admin_sessions" ADD COLUMN IF NOT EXISTS "revoke_reason" varchar(64);

UPDATE "admin_sessions" SET "last_activity_at" = "created_at" WHERE "last_activity_at" < "created_at";

-- Rotation looks the previous credential up by hash on every refresh.
CREATE INDEX IF NOT EXISTS "idx_admin_sessions_prev_token" ON "admin_sessions" ("prev_token_hash");

-- ─────────────────────────────────────────────────────────────────────────────
-- Invitations, password resets, recovery codes, password history
-- Only hashes are ever stored; the raw token exists solely in the email.
-- ─────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS "admin_invitations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "admin_user_id" uuid NOT NULL REFERENCES "admin_users"("id") ON DELETE CASCADE,
  "email" varchar(255) NOT NULL,
  "token_hash" varchar(255) NOT NULL UNIQUE,
  "invited_by" uuid REFERENCES "admin_users"("id") ON DELETE SET NULL,
  "expires_at" timestamptz NOT NULL,
  "accepted_at" timestamptz,
  "revoked_at" timestamptz,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "idx_admin_invitations_admin" ON "admin_invitations" ("admin_user_id");
CREATE INDEX IF NOT EXISTS "idx_admin_invitations_email" ON "admin_invitations" ("email");

CREATE TABLE IF NOT EXISTS "admin_password_resets" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "admin_user_id" uuid NOT NULL REFERENCES "admin_users"("id") ON DELETE CASCADE,
  "token_hash" varchar(255) NOT NULL UNIQUE,
  "expires_at" timestamptz NOT NULL,
  "used_at" timestamptz,
  "initiated_by" uuid REFERENCES "admin_users"("id") ON DELETE SET NULL,
  "request_ip" varchar(45),
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "idx_admin_password_resets_admin" ON "admin_password_resets" ("admin_user_id");

CREATE TABLE IF NOT EXISTS "admin_recovery_codes" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "admin_user_id" uuid NOT NULL REFERENCES "admin_users"("id") ON DELETE CASCADE,
  "code_hash" varchar(255) NOT NULL,
  "used_at" timestamptz,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "idx_admin_recovery_codes_admin" ON "admin_recovery_codes" ("admin_user_id");

CREATE TABLE IF NOT EXISTS "admin_password_history" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "admin_user_id" uuid NOT NULL REFERENCES "admin_users"("id") ON DELETE CASCADE,
  "password_hash" varchar(255) NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "idx_admin_password_history_admin" ON "admin_password_history" ("admin_user_id");

-- ─────────────────────────────────────────────────────────────────────────────
-- audit_logs: actor/session/outcome context, then append-only enforcement
-- ─────────────────────────────────────────────────────────────────────────────

ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "actor_email" varchar(255);
ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "actor_role" varchar(50);
ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "target_admin_id" uuid;
ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "request_id" varchar(64);
ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "session_id" uuid;
ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "outcome" varchar(16) DEFAULT 'success' NOT NULL;

CREATE INDEX IF NOT EXISTS "idx_audit_logs_action" ON "audit_logs" ("action");
CREATE INDEX IF NOT EXISTS "idx_audit_logs_target" ON "audit_logs" ("target_admin_id");

-- The trail is evidence, so it must not be rewritable by the same credentials
-- that perform the actions it records (NIST SP 800-53 AU-9). A trigger is used
-- rather than `REVOKE UPDATE, DELETE` because the application's database role
-- name differs per environment; the REVOKE remains a recommended additional
-- ops-level control on top of this.
--
-- Retention deletion is still possible for an operator: they must first
-- `ALTER TABLE audit_logs DISABLE TRIGGER audit_logs_append_only`, which
-- requires table ownership the application role should not hold.
CREATE OR REPLACE FUNCTION audit_logs_reject_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only: % is not permitted', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS audit_logs_append_only ON "audit_logs";
CREATE TRIGGER audit_logs_append_only
  BEFORE UPDATE OR DELETE ON "audit_logs"
  FOR EACH ROW EXECUTE FUNCTION audit_logs_reject_mutation();
