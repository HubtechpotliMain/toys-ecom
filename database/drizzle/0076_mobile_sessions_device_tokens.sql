-- Mobile application support (docs/mobile/01-mobile-architecture.md §6, §10, §18).
-- Every statement is additive and idempotent; nothing is dropped or rewritten.

-- ─── 1. Session transport ────────────────────────────────────────────────────
-- A session is issued for exactly one delivery contract: `cookie` (browser,
-- HttpOnly refresh cookie + CSRF double-submit) or `bearer` (native app, JSON
-- body only, no cookie ever set). Recorded once at issuance so /auth/refresh
-- can refuse a bearer-session token that arrives through the cookie fallback.
-- Existing rows default to `cookie`, which is exactly what they were.
ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "transport" varchar(10) DEFAULT 'cookie' NOT NULL;
ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "client_platform" varchar(16);
ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "app_version" varchar(32);

-- ─── 2. Push delivery targets ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS "device_tokens" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid REFERENCES "users"("id") ON DELETE cascade,
  "expo_push_token" varchar(255) NOT NULL,
  "platform" varchar(16) NOT NULL,
  "device_id" varchar(255),
  "app_version" varchar(32),
  "locale" varchar(16),
  "last_seen_at" timestamptz DEFAULT now() NOT NULL,
  "revoked_at" timestamptz,
  "last_error" text,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "device_tokens_expo_push_token_unique" UNIQUE ("expo_push_token")
);
CREATE INDEX IF NOT EXISTS "idx_device_tokens_user" ON "device_tokens" ("user_id");
CREATE INDEX IF NOT EXISTS "idx_device_tokens_device" ON "device_tokens" ("device_id");

-- ─── 3. Promotional push consent ─────────────────────────────────────────────
-- Transactional pushes (order/payment/shipping) are service messages and go
-- to every registered device. Promotional pushes require this explicit opt-in.
ALTER TABLE "customer_preferences" ADD COLUMN IF NOT EXISTS "marketing_push" boolean DEFAULT false NOT NULL;
