-- Document 010 Phase 10.3 — AI Infrastructure (jobs, cost rollups)

CREATE TABLE IF NOT EXISTS "ai_jobs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "job_type" varchar(50) NOT NULL,
  "status" varchar(20) DEFAULT 'pending' NOT NULL,
  "priority" integer DEFAULT 100 NOT NULL,
  "module" varchar(50) NOT NULL,
  "feature" varchar(80) NOT NULL,
  "prompt_slug" varchar(100),
  "payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "result" jsonb,
  "progress" integer DEFAULT 0 NOT NULL,
  "total_items" integer DEFAULT 1 NOT NULL,
  "processed_items" integer DEFAULT 0 NOT NULL,
  "failed_items" integer DEFAULT 0 NOT NULL,
  "attempts" integer DEFAULT 0 NOT NULL,
  "max_attempts" integer DEFAULT 3 NOT NULL,
  "scheduled_at" timestamp with time zone,
  "started_at" timestamp with time zone,
  "completed_at" timestamp with time zone,
  "error" text,
  "dead_letter_reason" text,
  "correlation_id" varchar(64),
  "created_by" uuid,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_ai_jobs_status" ON "ai_jobs" ("status", "created_at");
CREATE INDEX IF NOT EXISTS "idx_ai_jobs_type" ON "ai_jobs" ("job_type");
CREATE INDEX IF NOT EXISTS "idx_ai_jobs_created_by" ON "ai_jobs" ("created_by");

CREATE TABLE IF NOT EXISTS "ai_cost_daily" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "day" date NOT NULL,
  "module" varchar(50) NOT NULL,
  "provider" varchar(40) NOT NULL,
  "requests" integer DEFAULT 0 NOT NULL,
  "tokens" integer DEFAULT 0 NOT NULL,
  "cost" numeric(12, 6) DEFAULT '0' NOT NULL,
  "cache_hits" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  UNIQUE("day", "module", "provider")
);

CREATE INDEX IF NOT EXISTS "idx_ai_cost_daily_day" ON "ai_cost_daily" ("day");
