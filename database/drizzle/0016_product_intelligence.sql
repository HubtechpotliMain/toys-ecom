-- Phase 6.4 — Enterprise Product Intelligence

ALTER TABLE "product_relations"
  ADD COLUMN IF NOT EXISTS "source" varchar(20) NOT NULL DEFAULT 'manual',
  ADD COLUMN IF NOT EXISTS "priority" integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "is_active" boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "notes" text;

ALTER TABLE "product_analytics_daily"
  ADD COLUMN IF NOT EXISTS "unique_visitors" integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "wishlist_adds" integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "clicks" integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "returns" integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "refunds" integer NOT NULL DEFAULT 0;

ALTER TABLE "audit_logs"
  ADD COLUMN IF NOT EXISTS "module" varchar(50),
  ADD COLUMN IF NOT EXISTS "reason" text;

ALTER TABLE "products"
  ADD COLUMN IF NOT EXISTS "trending_score" numeric(10, 4) NOT NULL DEFAULT '0',
  ADD COLUMN IF NOT EXISTS "popularity_score" numeric(10, 4) NOT NULL DEFAULT '0',
  ADD COLUMN IF NOT EXISTS "customer_interest_score" numeric(10, 4) NOT NULL DEFAULT '0';

CREATE TABLE IF NOT EXISTS "product_relationship_rules" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "relation_type" varchar(50) NOT NULL,
  "strategy" varchar(50) NOT NULL,
  "priority" integer NOT NULL DEFAULT 0,
  "max_results" integer NOT NULL DEFAULT 8,
  "is_active" boolean NOT NULL DEFAULT true,
  "config" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_product_relationship_rules_type"
  ON "product_relationship_rules" ("relation_type", "priority" DESC);

CREATE TABLE IF NOT EXISTS "import_export_jobs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "job_type" varchar(20) NOT NULL,
  "format" varchar(10) NOT NULL DEFAULT 'csv',
  "status" varchar(30) NOT NULL DEFAULT 'pending',
  "file_key" text,
  "column_mapping" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "filters" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "total_rows" integer NOT NULL DEFAULT 0,
  "processed" integer NOT NULL DEFAULT 0,
  "failed" integer NOT NULL DEFAULT 0,
  "error_report" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "rollback_snapshot_id" uuid,
  "created_by" uuid,
  "started_at" timestamp with time zone,
  "completed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_import_export_jobs_status"
  ON "import_export_jobs" ("status", "created_at" DESC);

CREATE INDEX IF NOT EXISTS "idx_import_export_jobs_created_by"
  ON "import_export_jobs" ("created_by");

CREATE INDEX IF NOT EXISTS "idx_product_analytics_product_date"
  ON "product_analytics_daily" ("product_id", "date" DESC);

CREATE INDEX IF NOT EXISTS "idx_products_missing_seo"
  ON "products" ("id")
  WHERE "deleted_at" IS NULL AND ("meta_title" IS NULL OR "meta_description" IS NULL);
