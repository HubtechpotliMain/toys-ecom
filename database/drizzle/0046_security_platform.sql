-- Document 018 — Enterprise Security & Compliance Platform

CREATE TABLE IF NOT EXISTS "security_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "event_type" varchar(80) NOT NULL,
  "severity" varchar(20) DEFAULT 'info' NOT NULL,
  "actor_type" varchar(30),
  "actor_id" varchar(36),
  "target_type" varchar(50),
  "target_id" varchar(36),
  "ip_address" varchar(45),
  "user_agent" text,
  "request_id" varchar(64),
  "payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "idx_security_events_type" ON "security_events" ("event_type");
CREATE INDEX IF NOT EXISTS "idx_security_events_severity" ON "security_events" ("severity");
CREATE INDEX IF NOT EXISTS "idx_security_events_created" ON "security_events" ("created_at");

CREATE TABLE IF NOT EXISTS "security_fraud_signals" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "signal_type" varchar(80) NOT NULL,
  "risk_score" integer DEFAULT 0 NOT NULL,
  "status" varchar(30) DEFAULT 'open' NOT NULL,
  "user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "order_id" uuid,
  "ip_address" varchar(45),
  "details" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "resolved_at" timestamptz,
  "resolved_by" uuid REFERENCES "admin_users"("id"),
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "idx_security_fraud_status" ON "security_fraud_signals" ("status");
CREATE INDEX IF NOT EXISTS "idx_security_fraud_user" ON "security_fraud_signals" ("user_id");
CREATE INDEX IF NOT EXISTS "idx_security_fraud_type" ON "security_fraud_signals" ("signal_type");

CREATE TABLE IF NOT EXISTS "security_threat_alerts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "alert_type" varchar(80) NOT NULL,
  "severity" varchar(20) DEFAULT 'medium' NOT NULL,
  "title" varchar(255) NOT NULL,
  "description" text,
  "status" varchar(30) DEFAULT 'open' NOT NULL,
  "source" varchar(80),
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "acknowledged_at" timestamptz,
  "acknowledged_by" uuid REFERENCES "admin_users"("id"),
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "idx_security_threats_status" ON "security_threat_alerts" ("status");
CREATE INDEX IF NOT EXISTS "idx_security_threats_severity" ON "security_threat_alerts" ("severity");

CREATE TABLE IF NOT EXISTS "security_consent_records" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid REFERENCES "users"("id") ON DELETE CASCADE,
  "guest_id" varchar(255),
  "consent_type" varchar(50) NOT NULL,
  "granted" boolean DEFAULT false NOT NULL,
  "version" varchar(40) DEFAULT '1.0' NOT NULL,
  "source" varchar(80),
  "ip_address" varchar(45),
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "idx_security_consent_user" ON "security_consent_records" ("user_id");
CREATE INDEX IF NOT EXISTS "idx_security_consent_type" ON "security_consent_records" ("consent_type");

CREATE TABLE IF NOT EXISTS "security_data_requests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "email" varchar(255) NOT NULL,
  "request_type" varchar(40) NOT NULL,
  "status" varchar(30) DEFAULT 'pending' NOT NULL,
  "payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "processed_at" timestamptz,
  "processed_by" uuid REFERENCES "admin_users"("id"),
  "notes" text,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "idx_security_data_req_status" ON "security_data_requests" ("status");
CREATE INDEX IF NOT EXISTS "idx_security_data_req_user" ON "security_data_requests" ("user_id");

CREATE TABLE IF NOT EXISTS "security_policies" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "slug" varchar(80) NOT NULL,
  "name" varchar(120) NOT NULL,
  "category" varchar(50) NOT NULL,
  "config" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "uq_security_policies_slug" UNIQUE("slug")
);

CREATE TABLE IF NOT EXISTS "security_ip_reputation" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "ip_address" varchar(45) NOT NULL,
  "score" integer DEFAULT 0 NOT NULL,
  "hits" integer DEFAULT 1 NOT NULL,
  "last_seen_at" timestamptz DEFAULT now() NOT NULL,
  "reason" varchar(120),
  "blocked" boolean DEFAULT false NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "uq_security_ip" UNIQUE("ip_address")
);

-- Default security policies (policy-driven, not hardcoded in business modules)
INSERT INTO "security_policies" ("slug", "name", "category", "config")
SELECT 'login-velocity', 'Login Velocity', 'fraud', '{"maxAttempts":5,"windowSeconds":900,"lockoutSeconds":900}'::jsonb
WHERE NOT EXISTS (SELECT 1 FROM "security_policies" WHERE "slug" = 'login-velocity');

INSERT INTO "security_policies" ("slug", "name", "category", "config")
SELECT 'coupon-abuse', 'Coupon Abuse', 'fraud', '{"maxRedemptionsPerHour":10,"maxDistinctAccounts":5}'::jsonb
WHERE NOT EXISTS (SELECT 1 FROM "security_policies" WHERE "slug" = 'coupon-abuse');

INSERT INTO "security_policies" ("slug", "name", "category", "config")
SELECT 'checkout-velocity', 'Checkout Velocity', 'fraud', '{"maxOrdersPerHour":8,"maxOrdersPerDay":20}'::jsonb
WHERE NOT EXISTS (SELECT 1 FROM "security_policies" WHERE "slug" = 'checkout-velocity');

INSERT INTO "security_policies" ("slug", "name", "category", "config")
SELECT 'bot-protection', 'Bot Protection', 'bot', '{"loginCaptchaAfterFailures":3,"registrationCaptcha":true,"searchRateLimit":60}'::jsonb
WHERE NOT EXISTS (SELECT 1 FROM "security_policies" WHERE "slug" = 'bot-protection');

INSERT INTO "security_policies" ("slug", "name", "category", "config")
SELECT 'file-upload', 'File Upload Security', 'file', '{"maxBytes":52428800,"allowedMime":["image/jpeg","image/png","image/webp","image/avif","image/gif","video/mp4","application/pdf"],"requireSignedUrl":true,"virusScanHook":true}'::jsonb
WHERE NOT EXISTS (SELECT 1 FROM "security_policies" WHERE "slug" = 'file-upload');

INSERT INTO "security_policies" ("slug", "name", "category", "config")
SELECT 'data-retention', 'Data Retention', 'compliance', '{"auditDays":365,"securityEventsDays":180,"consentVersion":"1.0"}'::jsonb
WHERE NOT EXISTS (SELECT 1 FROM "security_policies" WHERE "slug" = 'data-retention');

INSERT INTO "security_policies" ("slug", "name", "category", "config")
SELECT 'security-headers', 'Security Headers', 'api', '{"frameAncestors":"none","referrerPolicy":"strict-origin-when-cross-origin","permissionsPolicy":"camera=(), microphone=(), geolocation=()"}'::jsonb
WHERE NOT EXISTS (SELECT 1 FROM "security_policies" WHERE "slug" = 'security-headers');
