-- Document 018 Phase completion (18.1–18.6)

CREATE TABLE IF NOT EXISTS "oauth_identities" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "provider" varchar(40) NOT NULL,
  "provider_user_id" varchar(255) NOT NULL,
  "email" varchar(255),
  "display_name" varchar(255),
  "avatar_url" text,
  "access_token_enc" text,
  "refresh_token_enc" text,
  "raw_profile" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "uq_oauth_provider_user" UNIQUE("provider", "provider_user_id")
);
CREATE INDEX IF NOT EXISTS "idx_oauth_user" ON "oauth_identities" ("user_id");

CREATE TABLE IF NOT EXISTS "magic_link_tokens" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "email" varchar(255) NOT NULL,
  "token_hash" varchar(128) NOT NULL,
  "expires_at" timestamptz NOT NULL,
  "used_at" timestamptz,
  "ip_address" varchar(45),
  "user_agent" text,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "uq_magic_link_hash" UNIQUE("token_hash")
);
CREATE INDEX IF NOT EXISTS "idx_magic_link_email" ON "magic_link_tokens" ("email");

CREATE TABLE IF NOT EXISTS "abac_policies" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "slug" varchar(80) NOT NULL,
  "name" varchar(120) NOT NULL,
  "resource" varchar(80) NOT NULL,
  "action" varchar(80) NOT NULL,
  "effect" varchar(20) DEFAULT 'allow' NOT NULL,
  "conditions" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "priority" integer DEFAULT 100 NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "uq_abac_policies_slug" UNIQUE("slug")
);

CREATE TABLE IF NOT EXISTS "security_alert_channels" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "name" varchar(80) NOT NULL,
  "channel_type" varchar(40) NOT NULL,
  "config" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "min_severity" varchar(20) DEFAULT 'high' NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "uq_security_alert_channels_name" UNIQUE("name")
);

CREATE TABLE IF NOT EXISTS "security_secrets_meta" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "key_name" varchar(120) NOT NULL,
  "description" text,
  "ciphertext" text NOT NULL,
  "rotated_at" timestamptz,
  "created_by" uuid REFERENCES "admin_users"("id"),
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "uq_security_secrets_key" UNIQUE("key_name")
);

CREATE TABLE IF NOT EXISTS "security_pen_test_items" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "category" varchar(80) NOT NULL,
  "title" varchar(255) NOT NULL,
  "owasp_id" varchar(40),
  "status" varchar(30) DEFAULT 'pending' NOT NULL,
  "notes" text,
  "last_checked_at" timestamptz,
  "checked_by" uuid REFERENCES "admin_users"("id"),
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "idx_pen_test_status" ON "security_pen_test_items" ("status");

-- Seed ABAC foundation policies
INSERT INTO "abac_policies" ("slug", "name", "resource", "action", "effect", "conditions", "priority")
SELECT 'order-own-read', 'Customers read own orders', 'order', 'read', 'allow',
  '{"requireAuthenticated":true,"ownerAttribute":"userId","matchSubject":"sub"}'::jsonb, 10
WHERE NOT EXISTS (SELECT 1 FROM "abac_policies" WHERE "slug" = 'order-own-read');

INSERT INTO "abac_policies" ("slug", "name", "resource", "action", "effect", "conditions", "priority")
SELECT 'pii-admin-only', 'PII fields admin only', 'pii', 'read', 'deny',
  '{"unlessRoles":["super_admin","admin"],"unlessPermissions":["security:manage"]}'::jsonb, 5
WHERE NOT EXISTS (SELECT 1 FROM "abac_policies" WHERE "slug" = 'pii-admin-only');

-- Default Slack/webhook channel (inactive until configured)
INSERT INTO "security_alert_channels" ("name", "channel_type", "config", "min_severity", "is_active")
SELECT 'slack-security', 'slack', '{"webhookUrlEnv":"SECURITY_SLACK_WEBHOOK_URL"}'::jsonb, 'high', false
WHERE NOT EXISTS (SELECT 1 FROM "security_alert_channels" WHERE "name" = 'slack-security');

INSERT INTO "security_alert_channels" ("name", "channel_type", "config", "min_severity", "is_active")
SELECT 'webhook-security', 'webhook', '{"urlEnv":"SECURITY_ALERT_WEBHOOK_URL"}'::jsonb, 'high', false
WHERE NOT EXISTS (SELECT 1 FROM "security_alert_channels" WHERE "name" = 'webhook-security');

-- OWASP Top 10 checklist seed
INSERT INTO "security_pen_test_items" ("category", "title", "owasp_id", "status")
SELECT v.category, v.title, v.owasp_id, 'pending'
FROM (VALUES
  ('injection', 'SQL / NoSQL injection on search & filters', 'A03:2021'),
  ('broken_auth', 'Session fixation / JWT algorithm confusion', 'A07:2021'),
  ('broken_access', 'IDOR on orders, users, admin resources', 'A01:2021'),
  ('xss', 'Stored XSS in reviews / CMS content', 'A03:2021'),
  ('csrf', 'CSRF on state-changing cookie auth routes', 'A01:2021'),
  ('ssrf', 'SSRF via webhooks / media fetch', 'A10:2021'),
  ('insecure_design', 'Coupon / referral abuse velocity', 'A04:2021'),
  ('misconfig', 'Security headers, CORS, debug endpoints', 'A05:2021'),
  ('vulnerable_components', 'Dependency audit (npm audit)', 'A06:2021'),
  ('logging', 'Failed login & permission denial auditing', 'A09:2021')
) AS v(category, title, owasp_id)
WHERE NOT EXISTS (
  SELECT 1 FROM "security_pen_test_items" p WHERE p.title = v.title
);
