-- Same defect class as 0089, found while auditing it.
--
-- Drizzle lists every mapped column in an INSERT (defaulted ones as `default`),
-- so a column present in the model but absent from the database makes EVERY
-- insert into that table fail outright. These five tables each had such columns
-- in production, verified by replaying the emitted statements:
--   redirects       -> column "hit_count" of relation "redirects" does not exist
--   seo_metadata    -> column "noindex" of relation "seo_metadata" does not exist
--   meta_templates  -> column "robots_default" ... does not exist
--   event_tracking  -> defaulted "source_module" / "event_version" absent
--   scheduled_variant_prices -> audit columns absent (fails only on explicit write)
--
-- Types, defaults and nullability below are generated from the Drizzle models,
-- so the database ends up matching what the ORM already assumes. Purely
-- additive: no column is dropped, retyped or renamed, and no row is modified
-- beyond receiving the declared defaults.
ALTER TABLE "seo_metadata" ADD COLUMN IF NOT EXISTS "twitter_title" varchar(255);
ALTER TABLE "seo_metadata" ADD COLUMN IF NOT EXISTS "twitter_description" text;
ALTER TABLE "seo_metadata" ADD COLUMN IF NOT EXISTS "twitter_image" text;
ALTER TABLE "seo_metadata" ADD COLUMN IF NOT EXISTS "noindex" boolean DEFAULT false NOT NULL;
ALTER TABLE "seo_metadata" ADD COLUMN IF NOT EXISTS "nofollow" boolean DEFAULT false NOT NULL;
ALTER TABLE "seo_metadata" ADD COLUMN IF NOT EXISTS "structured_data" jsonb;
ALTER TABLE "seo_metadata" ADD COLUMN IF NOT EXISTS "breadcrumb_schema" jsonb;
ALTER TABLE "seo_metadata" ADD COLUMN IF NOT EXISTS "keywords" text;
ALTER TABLE "seo_metadata" ADD COLUMN IF NOT EXISTS "author" varchar(255);
ALTER TABLE "seo_metadata" ADD COLUMN IF NOT EXISTS "lang" varchar(10) DEFAULT 'en';
ALTER TABLE "seo_metadata" ADD COLUMN IF NOT EXISTS "hreflang" jsonb;
ALTER TABLE "seo_metadata" ADD COLUMN IF NOT EXISTS "priority" numeric(3, 1) DEFAULT '0.5';
ALTER TABLE "seo_metadata" ADD COLUMN IF NOT EXISTS "change_frequency" varchar(20) DEFAULT 'weekly';
ALTER TABLE "redirects" ADD COLUMN IF NOT EXISTS "hit_count" integer DEFAULT 0 NOT NULL;
ALTER TABLE "redirects" ADD COLUMN IF NOT EXISTS "last_hit_at" timestamp with time zone;
ALTER TABLE "redirects" ADD COLUMN IF NOT EXISTS "notes" text;
ALTER TABLE "meta_templates" ADD COLUMN IF NOT EXISTS "og_title_template" varchar(500);
ALTER TABLE "meta_templates" ADD COLUMN IF NOT EXISTS "og_description_template" text;
ALTER TABLE "meta_templates" ADD COLUMN IF NOT EXISTS "schema_template" text;
ALTER TABLE "meta_templates" ADD COLUMN IF NOT EXISTS "robots_default" varchar(100) DEFAULT 'index,follow';
ALTER TABLE "meta_templates" ADD COLUMN IF NOT EXISTS "priority_default" numeric(3, 1) DEFAULT '0.5';
ALTER TABLE "meta_templates" ADD COLUMN IF NOT EXISTS "change_freq_default" varchar(20) DEFAULT 'weekly';
ALTER TABLE "event_tracking" ADD COLUMN IF NOT EXISTS "anonymous_id" varchar(100);
ALTER TABLE "event_tracking" ADD COLUMN IF NOT EXISTS "brand_id" uuid;
ALTER TABLE "event_tracking" ADD COLUMN IF NOT EXISTS "source_module" varchar(50) DEFAULT 'api' NOT NULL;
ALTER TABLE "event_tracking" ADD COLUMN IF NOT EXISTS "idempotency_key" varchar(191);
ALTER TABLE "event_tracking" ADD COLUMN IF NOT EXISTS "event_version" integer DEFAULT 1 NOT NULL;
ALTER TABLE "event_tracking" ADD COLUMN IF NOT EXISTS "processed_at" timestamp with time zone;
ALTER TABLE "scheduled_variant_prices" ADD COLUMN IF NOT EXISTS "updated_by" uuid;
ALTER TABLE "scheduled_variant_prices" ADD COLUMN IF NOT EXISTS "deleted_by" uuid;
