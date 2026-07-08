-- Phase 7 — Enterprise Media & Digital Asset Management

ALTER TABLE "media_folders"
  ADD COLUMN IF NOT EXISTS "color" varchar(20),
  ADD COLUMN IF NOT EXISTS "icon" varchar(50),
  ADD COLUMN IF NOT EXISTS "description" text;

ALTER TABLE "media_assets"
  ADD COLUMN IF NOT EXISTS "alt_text" text,
  ADD COLUMN IF NOT EXISTS "caption" text,
  ADD COLUMN IF NOT EXISTS "blur_hash" varchar(100),
  ADD COLUMN IF NOT EXISTS "is_favorite" boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "trashed_at" timestamp with time zone,
  ADD COLUMN IF NOT EXISTS "asset_type" varchar(30) NOT NULL DEFAULT 'image';

ALTER TABLE "media_tags"
  ADD COLUMN IF NOT EXISTS "source" varchar(20) NOT NULL DEFAULT 'manual',
  ADD COLUMN IF NOT EXISTS "tag_type" varchar(30) NOT NULL DEFAULT 'general';

CREATE TABLE IF NOT EXISTS "media_variants" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "asset_id" uuid NOT NULL REFERENCES "media_assets"("id") ON DELETE CASCADE,
  "variant_type" varchar(30) NOT NULL,
  "r2_key" varchar(800) NOT NULL,
  "public_url" text NOT NULL,
  "mime_type" varchar(100) NOT NULL,
  "width" integer,
  "height" integer,
  "size_bytes" integer NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_media_variant_asset_type"
  ON "media_variants" ("asset_id", "variant_type");

CREATE INDEX IF NOT EXISTS "idx_media_variants_asset"
  ON "media_variants" ("asset_id");

CREATE TABLE IF NOT EXISTS "media_collections" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "name" varchar(120) NOT NULL,
  "slug" varchar(150) NOT NULL,
  "description" text,
  "cover_asset_id" uuid REFERENCES "media_assets"("id") ON DELETE SET NULL,
  "created_by" uuid,
  "updated_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "deleted_at" timestamp with time zone
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_media_collections_slug"
  ON "media_collections" ("slug")
  WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS "media_collection_assets" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "collection_id" uuid NOT NULL REFERENCES "media_collections"("id") ON DELETE CASCADE,
  "asset_id" uuid NOT NULL REFERENCES "media_assets"("id") ON DELETE CASCADE,
  "sort_order" integer NOT NULL DEFAULT 0,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_media_collection_asset"
  ON "media_collection_assets" ("collection_id", "asset_id");

CREATE TABLE IF NOT EXISTS "media_asset_versions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "asset_id" uuid NOT NULL REFERENCES "media_assets"("id") ON DELETE CASCADE,
  "version_number" integer NOT NULL,
  "r2_key" varchar(800) NOT NULL,
  "public_url" text NOT NULL,
  "filename" varchar(255) NOT NULL,
  "mime_type" varchar(100) NOT NULL,
  "size_bytes" integer NOT NULL,
  "width" integer,
  "height" integer,
  "change_summary" text,
  "created_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_media_asset_version"
  ON "media_asset_versions" ("asset_id", "version_number");

CREATE TABLE IF NOT EXISTS "media_processing_jobs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "asset_id" uuid NOT NULL REFERENCES "media_assets"("id") ON DELETE CASCADE,
  "job_type" varchar(40) NOT NULL,
  "status" varchar(30) NOT NULL DEFAULT 'pending',
  "attempts" integer NOT NULL DEFAULT 0,
  "last_error" text,
  "result" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "started_at" timestamp with time zone,
  "completed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_media_processing_jobs_status"
  ON "media_processing_jobs" ("status", "created_at");

CREATE INDEX IF NOT EXISTS "idx_media_assets_favorite"
  ON "media_assets" ("is_favorite")
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS "idx_media_assets_trashed"
  ON "media_assets" ("trashed_at")
  WHERE trashed_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS "idx_media_assets_status"
  ON "media_assets" ("status");
