-- Document 017 — Enterprise Performance Engineering Platform

CREATE TABLE IF NOT EXISTS "performance_metric_snapshots" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "metric_type" varchar(80) NOT NULL,
  "namespace" varchar(80),
  "value" numeric(18, 4) NOT NULL,
  "unit" varchar(20) DEFAULT 'ms' NOT NULL,
  "dimensions" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "captured_at" timestamptz DEFAULT now() NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "idx_perf_metrics_type_captured" ON "performance_metric_snapshots" ("metric_type", "captured_at");
CREATE INDEX IF NOT EXISTS "idx_perf_metrics_namespace" ON "performance_metric_snapshots" ("namespace");

CREATE TABLE IF NOT EXISTS "performance_benchmark_runs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "benchmark_type" varchar(80) NOT NULL,
  "status" varchar(30) DEFAULT 'pending' NOT NULL,
  "target" varchar(255),
  "duration_ms" integer,
  "result" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "error_message" text,
  "started_at" timestamptz,
  "completed_at" timestamptz,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "idx_perf_benchmarks_type" ON "performance_benchmark_runs" ("benchmark_type");
CREATE INDEX IF NOT EXISTS "idx_perf_benchmarks_status" ON "performance_benchmark_runs" ("status");

CREATE TABLE IF NOT EXISTS "performance_budgets" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "slug" varchar(80) NOT NULL,
  "name" varchar(120) NOT NULL,
  "metric_type" varchar(80) NOT NULL,
  "target_value" numeric(18, 4) NOT NULL,
  "unit" varchar(20) DEFAULT 'ms' NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "uq_perf_budgets_slug" UNIQUE("slug")
);

CREATE TABLE IF NOT EXISTS "performance_slow_queries" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "query_hash" varchar(64) NOT NULL,
  "query_preview" text NOT NULL,
  "duration_ms" integer NOT NULL,
  "source_module" varchar(80),
  "route" varchar(255),
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "captured_at" timestamptz DEFAULT now() NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "idx_perf_slow_queries_captured" ON "performance_slow_queries" ("captured_at");
CREATE INDEX IF NOT EXISTS "idx_perf_slow_queries_hash" ON "performance_slow_queries" ("query_hash");

CREATE TABLE IF NOT EXISTS "performance_cache_invalidations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "namespace" varchar(80) NOT NULL,
  "pattern" varchar(255) NOT NULL,
  "keys_deleted" integer DEFAULT 0 NOT NULL,
  "triggered_by" varchar(120),
  "actor_id" varchar(36),
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "idx_perf_cache_inv_namespace" ON "performance_cache_invalidations" ("namespace");

-- Default performance budgets
INSERT INTO "performance_budgets" ("slug", "name", "metric_type", "target_value", "unit")
SELECT 'homepage-lcp', 'Homepage LCP', 'lcp', 2000, 'ms'
WHERE NOT EXISTS (SELECT 1 FROM "performance_budgets" WHERE "slug" = 'homepage-lcp');

INSERT INTO "performance_budgets" ("slug", "name", "metric_type", "target_value", "unit")
SELECT 'product-page-lcp', 'Product Page LCP', 'lcp', 2000, 'ms'
WHERE NOT EXISTS (SELECT 1 FROM "performance_budgets" WHERE "slug" = 'product-page-lcp');

INSERT INTO "performance_budgets" ("slug", "name", "metric_type", "target_value", "unit")
SELECT 'search-latency', 'Search Response', 'search_latency', 100, 'ms'
WHERE NOT EXISTS (SELECT 1 FROM "performance_budgets" WHERE "slug" = 'search-latency');

INSERT INTO "performance_budgets" ("slug", "name", "metric_type", "target_value", "unit")
SELECT 'api-latency', 'API Response', 'api_latency', 200, 'ms'
WHERE NOT EXISTS (SELECT 1 FROM "performance_budgets" WHERE "slug" = 'api-latency');

INSERT INTO "performance_budgets" ("slug", "name", "metric_type", "target_value", "unit")
SELECT 'checkout-latency', 'Checkout', 'checkout_latency', 500, 'ms'
WHERE NOT EXISTS (SELECT 1 FROM "performance_budgets" WHERE "slug" = 'checkout-latency');

-- Enterprise rate limit rules
INSERT INTO "rate_limit_rules" ("name", "path", "method", "limit", "window_seconds")
SELECT 'search-api', '/v1/search', '*', 60, 60
WHERE NOT EXISTS (SELECT 1 FROM "rate_limit_rules" WHERE "name" = 'search-api');

INSERT INTO "rate_limit_rules" ("name", "path", "method", "limit", "window_seconds")
SELECT 'ai-api', '/v1/ai', '*', 20, 60
WHERE NOT EXISTS (SELECT 1 FROM "rate_limit_rules" WHERE "name" = 'ai-api');

INSERT INTO "rate_limit_rules" ("name", "path", "method", "limit", "window_seconds")
SELECT 'auth-login', '/v1/auth/login', 'POST', 10, 300
WHERE NOT EXISTS (SELECT 1 FROM "rate_limit_rules" WHERE "name" = 'auth-login');

INSERT INTO "rate_limit_rules" ("name", "path", "method", "limit", "window_seconds")
SELECT 'admin-api', '/v1/admin', '*', 200, 60
WHERE NOT EXISTS (SELECT 1 FROM "rate_limit_rules" WHERE "name" = 'admin-api');

INSERT INTO "rate_limit_rules" ("name", "path", "method", "limit", "window_seconds")
SELECT 'upload-api', '/v1/media', 'POST', 30, 60
WHERE NOT EXISTS (SELECT 1 FROM "rate_limit_rules" WHERE "name" = 'upload-api');
