-- Phase 6.2 — Enterprise Media Library (R2-backed asset catalog)

CREATE TABLE IF NOT EXISTS "media_folders" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "parent_id" uuid,
  "name" varchar(120) NOT NULL,
  "path" varchar(600) NOT NULL,
  "created_by" uuid,
  "updated_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "deleted_at" timestamp with time zone
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_media_folders_path"
  ON "media_folders" ("path")
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS "idx_media_folders_parent"
  ON "media_folders" ("parent_id");

CREATE TABLE IF NOT EXISTS "media_assets" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "folder_id" uuid,
  "r2_key" varchar(800) NOT NULL,
  "public_url" text NOT NULL,
  "filename" varchar(255) NOT NULL,
  "original_filename" varchar(255),
  "mime_type" varchar(100) NOT NULL,
  "size_bytes" integer NOT NULL,
  "width" integer,
  "height" integer,
  "duration_ms" integer,
  "etag" varchar(200),
  "sha256" varchar(64),
  "phash" varchar(32),
  "status" varchar(30) DEFAULT 'active' NOT NULL,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_by" uuid,
  "updated_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "deleted_at" timestamp with time zone
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_media_assets_r2_key"
  ON "media_assets" ("r2_key")
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS "idx_media_assets_folder"
  ON "media_assets" ("folder_id");

CREATE INDEX IF NOT EXISTS "idx_media_assets_mime_type"
  ON "media_assets" ("mime_type");

CREATE INDEX IF NOT EXISTS "idx_media_assets_created_at"
  ON "media_assets" ("created_at" DESC);

CREATE INDEX IF NOT EXISTS "idx_media_assets_sha256"
  ON "media_assets" ("sha256");

CREATE INDEX IF NOT EXISTS "idx_media_assets_phash"
  ON "media_assets" ("phash");

CREATE TABLE IF NOT EXISTS "media_tags" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "name" varchar(80) NOT NULL,
  "slug" varchar(120) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_media_tags_slug"
  ON "media_tags" ("slug");

CREATE TABLE IF NOT EXISTS "media_asset_tags" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "asset_id" uuid NOT NULL,
  "tag_id" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_media_asset_tag"
  ON "media_asset_tags" ("asset_id","tag_id");

CREATE INDEX IF NOT EXISTS "idx_media_asset_tags_asset"
  ON "media_asset_tags" ("asset_id");

CREATE INDEX IF NOT EXISTS "idx_media_asset_tags_tag"
  ON "media_asset_tags" ("tag_id");

CREATE TABLE IF NOT EXISTS "media_asset_usages" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "asset_id" uuid NOT NULL,
  "entity_type" varchar(60) NOT NULL,
  "entity_id" uuid NOT NULL,
  "field" varchar(60) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_media_asset_usage"
  ON "media_asset_usages" ("asset_id","entity_type","entity_id","field");

CREATE INDEX IF NOT EXISTS "idx_media_asset_usages_entity"
  ON "media_asset_usages" ("entity_type","entity_id");

ALTER TABLE "media_folders"
  ADD CONSTRAINT "media_folders_parent_id_media_folders_id_fk"
  FOREIGN KEY ("parent_id") REFERENCES "public"."media_folders"("id")
  ON DELETE set null ON UPDATE no action;

ALTER TABLE "media_assets"
  ADD CONSTRAINT "media_assets_folder_id_media_folders_id_fk"
  FOREIGN KEY ("folder_id") REFERENCES "public"."media_folders"("id")
  ON DELETE set null ON UPDATE no action;

ALTER TABLE "media_asset_tags"
  ADD CONSTRAINT "media_asset_tags_asset_id_media_assets_id_fk"
  FOREIGN KEY ("asset_id") REFERENCES "public"."media_assets"("id")
  ON DELETE cascade ON UPDATE no action;

ALTER TABLE "media_asset_tags"
  ADD CONSTRAINT "media_asset_tags_tag_id_media_tags_id_fk"
  FOREIGN KEY ("tag_id") REFERENCES "public"."media_tags"("id")
  ON DELETE cascade ON UPDATE no action;

ALTER TABLE "media_asset_usages"
  ADD CONSTRAINT "media_asset_usages_asset_id_media_assets_id_fk"
  FOREIGN KEY ("asset_id") REFERENCES "public"."media_assets"("id")
  ON DELETE cascade ON UPDATE no action;

