-- ============================================================
-- Search Platform — Migration 0032
-- ============================================================

CREATE TABLE IF NOT EXISTS "search_synonyms" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "term" varchar(255) NOT NULL UNIQUE,
  "synonyms" jsonb NOT NULL DEFAULT '[]',
  "is_active" boolean NOT NULL DEFAULT true,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_search_synonyms_term" ON "search_synonyms" ("term");

CREATE TABLE IF NOT EXISTS "search_stop_words" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "word" varchar(100) NOT NULL UNIQUE,
  "is_active" boolean NOT NULL DEFAULT true,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_search_stop_words_word" ON "search_stop_words" ("word");

CREATE TABLE IF NOT EXISTS "search_rules" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "rule_type" varchar(30) NOT NULL,
  "query_pattern" varchar(255),
  "entity_type" varchar(50),
  "entity_id" uuid,
  "boost_score" integer NOT NULL DEFAULT 0,
  "sort_order" integer NOT NULL DEFAULT 0,
  "starts_at" timestamp with time zone,
  "ends_at" timestamp with time zone,
  "is_active" boolean NOT NULL DEFAULT true,
  "notes" text,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_search_rules_type" ON "search_rules" ("rule_type", "is_active");
CREATE INDEX IF NOT EXISTS "idx_search_rules_query" ON "search_rules" ("query_pattern");

CREATE TABLE IF NOT EXISTS "search_index_jobs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "index_name" varchar(50) NOT NULL,
  "status" varchar(20) NOT NULL DEFAULT 'pending',
  "documents_count" integer NOT NULL DEFAULT 0,
  "error_message" text,
  "started_at" timestamp with time zone,
  "completed_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_search_index_jobs_status" ON "search_index_jobs" ("status", "created_at");

CREATE TABLE IF NOT EXISTS "search_logs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "query" varchar(255) NOT NULL,
  "user_id" uuid,
  "session_id" varchar(100),
  "result_count" integer NOT NULL DEFAULT 0,
  "latency_ms" integer,
  "filters" jsonb DEFAULT '{}',
  "source" varchar(30) NOT NULL DEFAULT 'web',
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_search_logs_query" ON "search_logs" ("query");
CREATE INDEX IF NOT EXISTS "idx_search_logs_created" ON "search_logs" ("created_at");
