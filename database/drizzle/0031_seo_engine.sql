-- ============================================================
-- SEO Engine Foundation — Migration 0031
-- ============================================================

-- Slug history for redirect-on-change
CREATE TABLE IF NOT EXISTS "slug_history" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "entity_type" varchar(50) NOT NULL,
  "entity_id" uuid NOT NULL,
  "slug" varchar(500) NOT NULL,
  "redirected_to" varchar(500),
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_slug_history_entity" ON "slug_history" ("entity_type", "entity_id");
CREATE INDEX IF NOT EXISTS "idx_slug_history_slug" ON "slug_history" ("slug");

-- SEO audit log (per-entity scored audit results)
CREATE TABLE IF NOT EXISTS "seo_audit_log" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "entity_type" varchar(50) NOT NULL,
  "entity_id" uuid,
  "path" varchar(500),
  "issues" jsonb NOT NULL DEFAULT '[]',
  "score" integer NOT NULL DEFAULT 0,
  "audited_at" timestamp with time zone NOT NULL DEFAULT now(),
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_seo_audit_entity" ON "seo_audit_log" ("entity_type", "entity_id");
CREATE INDEX IF NOT EXISTS "idx_seo_audit_score" ON "seo_audit_log" ("score");

-- SEO scores (latest score per entity)
CREATE TABLE IF NOT EXISTS "seo_scores" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "entity_type" varchar(50) NOT NULL,
  "entity_id" uuid NOT NULL,
  "title_score" integer NOT NULL DEFAULT 0,
  "description_score" integer NOT NULL DEFAULT 0,
  "schema_score" integer NOT NULL DEFAULT 0,
  "image_score" integer NOT NULL DEFAULT 0,
  "link_score" integer NOT NULL DEFAULT 0,
  "content_score" integer NOT NULL DEFAULT 0,
  "overall_score" integer NOT NULL DEFAULT 0,
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "uq_seo_scores_entity" ON "seo_scores" ("entity_type", "entity_id");

-- SEO FAQs (per entity — powers FAQ schema)
CREATE TABLE IF NOT EXISTS "seo_faqs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "entity_type" varchar(50) NOT NULL,
  "entity_id" uuid NOT NULL,
  "question" varchar(500) NOT NULL,
  "answer" text NOT NULL,
  "sort_order" integer NOT NULL DEFAULT 0,
  "is_ai_generated" boolean NOT NULL DEFAULT false,
  "is_active" boolean NOT NULL DEFAULT true,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_seo_faqs_entity" ON "seo_faqs" ("entity_type", "entity_id");

-- SEO keywords (per entity suggestions)
CREATE TABLE IF NOT EXISTS "seo_keywords" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "entity_type" varchar(50) NOT NULL,
  "entity_id" uuid NOT NULL,
  "keyword" varchar(255) NOT NULL,
  "search_volume" integer,
  "difficulty" integer,
  "is_primary" boolean NOT NULL DEFAULT false,
  "source" varchar(50) NOT NULL DEFAULT 'manual',
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_seo_keywords_entity" ON "seo_keywords" ("entity_type", "entity_id");

-- SEO internal links suggestions
CREATE TABLE IF NOT EXISTS "seo_internal_links" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "source_entity_type" varchar(50) NOT NULL,
  "source_entity_id" uuid NOT NULL,
  "target_entity_type" varchar(50) NOT NULL,
  "target_entity_id" uuid NOT NULL,
  "anchor_text" varchar(255),
  "relevance_score" integer NOT NULL DEFAULT 0,
  "is_active" boolean NOT NULL DEFAULT true,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_seo_links_source" ON "seo_internal_links" ("source_entity_type", "source_entity_id");

-- Redirect analytics
ALTER TABLE "redirects" ADD COLUMN IF NOT EXISTS "hit_count" integer NOT NULL DEFAULT 0;
ALTER TABLE "redirects" ADD COLUMN IF NOT EXISTS "last_hit_at" timestamp with time zone;
ALTER TABLE "redirects" ADD COLUMN IF NOT EXISTS "notes" text;

-- Add language tags to seo_metadata
ALTER TABLE "seo_metadata" ADD COLUMN IF NOT EXISTS "lang" varchar(10) DEFAULT 'en';
ALTER TABLE "seo_metadata" ADD COLUMN IF NOT EXISTS "hreflang" jsonb;
ALTER TABLE "seo_metadata" ADD COLUMN IF NOT EXISTS "keywords" text;
ALTER TABLE "seo_metadata" ADD COLUMN IF NOT EXISTS "author" varchar(255);
ALTER TABLE "seo_metadata" ADD COLUMN IF NOT EXISTS "twitter_title" varchar(255);
ALTER TABLE "seo_metadata" ADD COLUMN IF NOT EXISTS "twitter_description" text;
ALTER TABLE "seo_metadata" ADD COLUMN IF NOT EXISTS "twitter_image" text;
ALTER TABLE "seo_metadata" ADD COLUMN IF NOT EXISTS "structured_data" jsonb;
ALTER TABLE "seo_metadata" ADD COLUMN IF NOT EXISTS "breadcrumb_schema" jsonb;
ALTER TABLE "seo_metadata" ADD COLUMN IF NOT EXISTS "noindex" boolean NOT NULL DEFAULT false;
ALTER TABLE "seo_metadata" ADD COLUMN IF NOT EXISTS "nofollow" boolean NOT NULL DEFAULT false;
ALTER TABLE "seo_metadata" ADD COLUMN IF NOT EXISTS "priority" numeric(3,1) DEFAULT 0.5;
ALTER TABLE "seo_metadata" ADD COLUMN IF NOT EXISTS "change_frequency" varchar(20) DEFAULT 'weekly';

-- Add template variables support to meta_templates
ALTER TABLE "meta_templates" ADD COLUMN IF NOT EXISTS "schema_template" text;
ALTER TABLE "meta_templates" ADD COLUMN IF NOT EXISTS "og_title_template" varchar(500);
ALTER TABLE "meta_templates" ADD COLUMN IF NOT EXISTS "og_description_template" text;
ALTER TABLE "meta_templates" ADD COLUMN IF NOT EXISTS "robots_default" varchar(100) DEFAULT 'index,follow';
ALTER TABLE "meta_templates" ADD COLUMN IF NOT EXISTS "priority_default" numeric(3,1) DEFAULT 0.5;
ALTER TABLE "meta_templates" ADD COLUMN IF NOT EXISTS "change_freq_default" varchar(20) DEFAULT 'weekly';
