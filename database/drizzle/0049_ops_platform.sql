-- Document 020 — Enterprise Production, DevOps & Platform Operations

CREATE TABLE IF NOT EXISTS "ops_environments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "slug" varchar(40) NOT NULL,
  "name" varchar(80) NOT NULL,
  "tier" varchar(40) NOT NULL,
  "web_url" text,
  "admin_url" text,
  "api_url" text,
  "is_active" boolean DEFAULT true NOT NULL,
  "config" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "uq_ops_environments_slug" UNIQUE("slug")
);

CREATE TABLE IF NOT EXISTS "ops_deployments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "environment" varchar(40) NOT NULL,
  "service" varchar(40) NOT NULL,
  "strategy" varchar(40) DEFAULT 'rolling' NOT NULL,
  "status" varchar(30) DEFAULT 'pending' NOT NULL,
  "version" varchar(120),
  "commit_sha" varchar(64),
  "branch" varchar(120),
  "image_tag" varchar(255),
  "triggered_by" varchar(120),
  "trigger_source" varchar(40) DEFAULT 'ci' NOT NULL,
  "started_at" timestamptz,
  "finished_at" timestamptz,
  "duration_ms" integer,
  "previous_deployment_id" uuid,
  "rollback_of" uuid,
  "verification" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "idx_ops_deployments_env" ON "ops_deployments" ("environment");
CREATE INDEX IF NOT EXISTS "idx_ops_deployments_status" ON "ops_deployments" ("status");
CREATE INDEX IF NOT EXISTS "idx_ops_deployments_created" ON "ops_deployments" ("created_at");

CREATE TABLE IF NOT EXISTS "ops_backup_jobs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "backup_type" varchar(40) NOT NULL,
  "environment" varchar(40) NOT NULL,
  "status" varchar(30) DEFAULT 'pending' NOT NULL,
  "schedule" varchar(40),
  "storage_uri" text,
  "size_bytes" bigint,
  "checksum" varchar(128),
  "verified" boolean DEFAULT false NOT NULL,
  "started_at" timestamptz,
  "finished_at" timestamptz,
  "error_message" text,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "idx_ops_backups_type" ON "ops_backup_jobs" ("backup_type");
CREATE INDEX IF NOT EXISTS "idx_ops_backups_status" ON "ops_backup_jobs" ("status");
CREATE INDEX IF NOT EXISTS "idx_ops_backups_created" ON "ops_backup_jobs" ("created_at");

CREATE TABLE IF NOT EXISTS "ops_incidents" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "title" varchar(255) NOT NULL,
  "severity" varchar(20) DEFAULT 'medium' NOT NULL,
  "status" varchar(30) DEFAULT 'open' NOT NULL,
  "service" varchar(80),
  "environment" varchar(40),
  "detected_at" timestamptz DEFAULT now() NOT NULL,
  "acknowledged_at" timestamptz,
  "resolved_at" timestamptz,
  "root_cause" text,
  "post_mortem" text,
  "timeline" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "idx_ops_incidents_status" ON "ops_incidents" ("status");
CREATE INDEX IF NOT EXISTS "idx_ops_incidents_severity" ON "ops_incidents" ("severity");

CREATE TABLE IF NOT EXISTS "ops_alerts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "alert_key" varchar(120) NOT NULL,
  "title" varchar(255) NOT NULL,
  "severity" varchar(20) DEFAULT 'warning' NOT NULL,
  "status" varchar(30) DEFAULT 'firing' NOT NULL,
  "service" varchar(80),
  "environment" varchar(40),
  "message" text,
  "fingerprint" varchar(64),
  "fired_at" timestamptz DEFAULT now() NOT NULL,
  "resolved_at" timestamptz,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "idx_ops_alerts_status" ON "ops_alerts" ("status");
CREATE INDEX IF NOT EXISTS "idx_ops_alerts_key" ON "ops_alerts" ("alert_key");

CREATE TABLE IF NOT EXISTS "ops_health_snapshots" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "environment" varchar(40) NOT NULL,
  "overall_status" varchar(30) NOT NULL,
  "checks" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "latency_ms" integer,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "idx_ops_health_env" ON "ops_health_snapshots" ("environment");
CREATE INDEX IF NOT EXISTS "idx_ops_health_created" ON "ops_health_snapshots" ("created_at");

INSERT INTO "ops_environments" ("slug", "name", "tier", "web_url", "admin_url", "api_url", "config")
VALUES
  ('local', 'Local', 'local', 'http://localhost:3000', 'http://localhost:3002', 'http://localhost:3001', '{"compose":"docker/docker-compose.yml"}'::jsonb),
  ('development', 'Development', 'nonprod', NULL, NULL, NULL, '{}'::jsonb),
  ('testing', 'Testing', 'nonprod', NULL, NULL, NULL, '{}'::jsonb),
  ('staging', 'Staging', 'nonprod', NULL, NULL, NULL, '{"hosting":{"web":"vercel","api":"railway"}}'::jsonb),
  ('production', 'Production', 'prod', NULL, NULL, NULL, '{"slo":{"availability":99.9},"hosting":{"web":"vercel","api":"railway","cdn":"cloudflare"}}'::jsonb)
ON CONFLICT ("slug") DO NOTHING;
