-- Document 019 — Enterprise Quality Engineering & Testing Platform

CREATE TABLE IF NOT EXISTS "quality_test_suites" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "slug" varchar(80) NOT NULL,
  "name" varchar(120) NOT NULL,
  "suite_type" varchar(40) NOT NULL,
  "command" text,
  "module" varchar(80),
  "is_active" boolean DEFAULT true NOT NULL,
  "config" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "uq_quality_suites_slug" UNIQUE("slug")
);

CREATE TABLE IF NOT EXISTS "quality_test_runs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "suite_id" uuid REFERENCES "quality_test_suites"("id") ON DELETE SET NULL,
  "suite_slug" varchar(80) NOT NULL,
  "suite_type" varchar(40) NOT NULL,
  "status" varchar(30) DEFAULT 'queued' NOT NULL,
  "trigger_source" varchar(40) DEFAULT 'manual' NOT NULL,
  "commit_sha" varchar(64),
  "branch" varchar(120),
  "passed" integer DEFAULT 0 NOT NULL,
  "failed" integer DEFAULT 0 NOT NULL,
  "skipped" integer DEFAULT 0 NOT NULL,
  "duration_ms" integer,
  "coverage_pct" numeric(5, 2),
  "report" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "started_at" timestamptz,
  "finished_at" timestamptz,
  "triggered_by" uuid REFERENCES "admin_users"("id"),
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "idx_quality_runs_suite" ON "quality_test_runs" ("suite_slug");
CREATE INDEX IF NOT EXISTS "idx_quality_runs_status" ON "quality_test_runs" ("status");
CREATE INDEX IF NOT EXISTS "idx_quality_runs_created" ON "quality_test_runs" ("created_at");

CREATE TABLE IF NOT EXISTS "quality_coverage_snapshots" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "scope" varchar(80) NOT NULL,
  "lines_pct" numeric(5, 2) NOT NULL,
  "branches_pct" numeric(5, 2),
  "functions_pct" numeric(5, 2),
  "statements_pct" numeric(5, 2),
  "threshold_pct" numeric(5, 2) DEFAULT '70' NOT NULL,
  "passed_gate" boolean DEFAULT false NOT NULL,
  "details" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "commit_sha" varchar(64),
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "idx_quality_coverage_scope" ON "quality_coverage_snapshots" ("scope");

CREATE TABLE IF NOT EXISTS "quality_gate_results" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "gate_name" varchar(80) NOT NULL,
  "status" varchar(30) NOT NULL,
  "score" numeric(5, 2),
  "blocking" boolean DEFAULT true NOT NULL,
  "checks" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "commit_sha" varchar(64),
  "branch" varchar(120),
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "idx_quality_gates_created" ON "quality_gate_results" ("created_at");

CREATE TABLE IF NOT EXISTS "quality_defects" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "title" varchar(255) NOT NULL,
  "severity" varchar(20) DEFAULT 'medium' NOT NULL,
  "status" varchar(30) DEFAULT 'open' NOT NULL,
  "module" varchar(80),
  "source" varchar(80),
  "linked_test_slug" varchar(80),
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "resolved_at" timestamptz,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "idx_quality_defects_status" ON "quality_defects" ("status");
CREATE INDEX IF NOT EXISTS "idx_quality_defects_module" ON "quality_defects" ("module");

CREATE TABLE IF NOT EXISTS "quality_budgets" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "slug" varchar(80) NOT NULL,
  "name" varchar(120) NOT NULL,
  "metric_type" varchar(50) NOT NULL,
  "target_value" numeric(12, 2) NOT NULL,
  "unit" varchar(20) DEFAULT 'pct' NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "uq_quality_budgets_slug" UNIQUE("slug")
);

CREATE TABLE IF NOT EXISTS "quality_contracts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "slug" varchar(80) NOT NULL,
  "name" varchar(120) NOT NULL,
  "consumer" varchar(80) NOT NULL,
  "provider" varchar(80) NOT NULL,
  "schema" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "last_status" varchar(30) DEFAULT 'unknown',
  "last_checked_at" timestamptz,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "uq_quality_contracts_slug" UNIQUE("slug")
);

-- Default suites (registry — CI/scripts execute; platform tracks results)
INSERT INTO "quality_test_suites" ("slug", "name", "suite_type", "command", "module")
SELECT v.slug, v.name, v.suite_type, v.command, v.module
FROM (VALUES
  ('unit-api', 'API Unit Tests', 'unit', 'pnpm --filter @toy-ecom/api test', 'api'),
  ('unit-web', 'Web Unit Tests', 'unit', 'pnpm --filter @repo/web test', 'web'),
  ('integration-api', 'API Integration', 'integration', 'pnpm --filter @toy-ecom/api test', 'api'),
  ('e2e-storefront', 'Storefront E2E', 'e2e', 'pnpm --filter @repo/web test:e2e', 'web'),
  ('visual-regression', 'Visual Regression', 'visual', 'pnpm --filter @repo/web test:e2e -- --grep @visual', 'web'),
  ('a11y', 'Accessibility WCAG AA', 'accessibility', 'pnpm --filter @repo/web test:e2e -- --grep @a11y', 'web'),
  ('performance', 'Performance Budgets', 'performance', 'node apps/api/scripts/load-test/run.mjs --scenario=health_burst', 'performance'),
  ('load', 'Load 10k Concurrent', 'load', 'node apps/api/scripts/load-test/run.mjs --scenario=mixed_burst', 'performance'),
  ('security-owasp', 'OWASP Security', 'security', 'node apps/api/scripts/security/owasp-checklist.mjs', 'security'),
  ('contracts', 'API Contract Tests', 'contract', 'pnpm --filter @toy-ecom/api exec vitest run test/quality/contracts.spec.ts', 'api'),
  ('smoke', 'Smoke Suite', 'smoke', 'pnpm --filter @toy-ecom/api exec vitest run test/quality/smoke.spec.ts', 'api'),
  ('regression', 'Regression Suite', 'regression', 'pnpm test', 'monorepo')
) AS v(slug, name, suite_type, command, module)
WHERE NOT EXISTS (SELECT 1 FROM "quality_test_suites" s WHERE s.slug = v.slug);

INSERT INTO "quality_budgets" ("slug", "name", "metric_type", "target_value", "unit")
SELECT v.slug, v.name, v.metric_type, v.target_value::numeric, v.unit
FROM (VALUES
  ('coverage-lines', 'Line Coverage', 'coverage_lines', '70', 'pct'),
  ('coverage-branches', 'Branch Coverage', 'coverage_branches', '60', 'pct'),
  ('pass-rate', 'Suite Pass Rate', 'pass_rate', '95', 'pct'),
  ('api-p95', 'API p95 Latency', 'api_p95_ms', '200', 'ms'),
  ('lcp', 'Lighthouse LCP', 'lcp_ms', '2500', 'ms'),
  ('a11y-score', 'Accessibility Score', 'a11y_score', '90', 'pct'),
  ('security-findings', 'Max Critical Security Findings', 'security_critical', '0', 'count')
) AS v(slug, name, metric_type, target_value, unit)
WHERE NOT EXISTS (SELECT 1 FROM "quality_budgets" b WHERE b.slug = v.slug);

INSERT INTO "quality_contracts" ("slug", "name", "consumer", "provider", "schema")
SELECT v.slug, v.name, v.consumer, v.provider, v.schema::jsonb
FROM (VALUES
  ('web-api-catalog', 'Web ↔ Catalog API', 'web', 'api', '{"endpoints":["GET /v1/products","GET /v1/categories"],"requiredFields":["id","slug","name"]}'),
  ('web-api-auth', 'Web ↔ Auth API', 'web', 'api', '{"endpoints":["POST /v1/auth/login","POST /v1/auth/refresh"],"requiredFields":["tokens","user"]}'),
  ('api-search', 'API ↔ Search', 'api', 'search', '{"endpoints":["GET /v1/search"],"requiredFields":["hits","query"]}'),
  ('api-ai', 'API ↔ AI Platform', 'api', 'ai', '{"endpoints":["POST /v1/ai/generate"],"requiredFields":["content"]}'),
  ('api-marketing', 'API ↔ Marketing', 'api', 'marketing', '{"endpoints":["GET /v1/marketing/coupons"],"requiredFields":["code"]}'),
  ('api-notifications', 'API ↔ Notifications', 'api', 'notifications', '{"events":["order.placed","otp.send"]}')
) AS v(slug, name, consumer, provider, schema)
WHERE NOT EXISTS (SELECT 1 FROM "quality_contracts" c WHERE c.slug = v.slug);
