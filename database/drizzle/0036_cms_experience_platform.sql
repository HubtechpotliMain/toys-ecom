-- Phase 14.1 — Enterprise Headless CMS Experience Platform

ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "page_type" varchar(50) NOT NULL DEFAULT 'custom';
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "status" varchar(30) NOT NULL DEFAULT 'draft';
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "locale" varchar(10) NOT NULL DEFAULT 'en';
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "blocks" jsonb NOT NULL DEFAULT '[]';
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "template_id" uuid;
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "excerpt" text;
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "cover_image_url" text;
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "cover_asset_id" uuid;
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "version" integer NOT NULL DEFAULT 1;
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "scheduled_at" timestamptz;
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "created_by" uuid;
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "updated_by" uuid;
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "locked_by" uuid;
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "locked_at" timestamptz;
ALTER TABLE "pages" ALTER COLUMN "content" SET DEFAULT '';

CREATE INDEX IF NOT EXISTS "idx_pages_type_status" ON "pages" ("page_type", "status");
CREATE INDEX IF NOT EXISTS "idx_pages_locale" ON "pages" ("locale");

ALTER TABLE "page_versions" ADD COLUMN IF NOT EXISTS "blocks" jsonb NOT NULL DEFAULT '[]';
ALTER TABLE "page_versions" ADD COLUMN IF NOT EXISTS "status" varchar(30);
ALTER TABLE "page_versions" ADD COLUMN IF NOT EXISTS "meta_title" varchar(255);
ALTER TABLE "page_versions" ADD COLUMN IF NOT EXISTS "meta_description" text;

CREATE TABLE IF NOT EXISTS "cms_templates" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "name" varchar(255) NOT NULL,
  "slug" varchar(255) NOT NULL UNIQUE,
  "description" text,
  "page_type" varchar(50) NOT NULL DEFAULT 'custom',
  "blocks" jsonb NOT NULL DEFAULT '[]',
  "is_active" boolean NOT NULL DEFAULT true,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "deleted_at" timestamptz
);
CREATE INDEX IF NOT EXISTS "idx_cms_templates_type" ON "cms_templates" ("page_type", "is_active");

CREATE TABLE IF NOT EXISTS "cms_menus" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "name" varchar(255) NOT NULL,
  "slug" varchar(255) NOT NULL UNIQUE,
  "location" varchar(50) NOT NULL,
  "locale" varchar(10) NOT NULL DEFAULT 'en',
  "is_active" boolean NOT NULL DEFAULT true,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "deleted_at" timestamptz
);
CREATE INDEX IF NOT EXISTS "idx_cms_menus_location" ON "cms_menus" ("location", "is_active");

CREATE TABLE IF NOT EXISTS "cms_menu_items" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "menu_id" uuid NOT NULL REFERENCES "cms_menus"("id") ON DELETE CASCADE,
  "parent_id" uuid,
  "label" varchar(255) NOT NULL,
  "url" text,
  "page_id" uuid REFERENCES "pages"("id") ON DELETE SET NULL,
  "open_in_new_tab" boolean NOT NULL DEFAULT false,
  "sort_order" integer NOT NULL DEFAULT 0,
  "is_active" boolean NOT NULL DEFAULT true,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_cms_menu_items_menu" ON "cms_menu_items" ("menu_id", "sort_order");
CREATE INDEX IF NOT EXISTS "idx_cms_menu_items_parent" ON "cms_menu_items" ("parent_id");

CREATE TABLE IF NOT EXISTS "cms_widgets" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "name" varchar(255) NOT NULL,
  "slug" varchar(255) NOT NULL UNIQUE,
  "widget_type" varchar(50) NOT NULL,
  "config" jsonb NOT NULL DEFAULT '{}',
  "placement" varchar(50) NOT NULL DEFAULT 'global',
  "sort_order" integer NOT NULL DEFAULT 0,
  "is_active" boolean NOT NULL DEFAULT true,
  "starts_at" timestamptz,
  "ends_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "deleted_at" timestamptz
);
CREATE INDEX IF NOT EXISTS "idx_cms_widgets_active" ON "cms_widgets" ("is_active", "placement");
CREATE INDEX IF NOT EXISTS "idx_cms_widgets_type" ON "cms_widgets" ("widget_type");

CREATE TABLE IF NOT EXISTS "cms_publish_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "entity_type" varchar(50) NOT NULL,
  "entity_id" uuid NOT NULL,
  "from_status" varchar(30),
  "to_status" varchar(30) NOT NULL,
  "actor_id" uuid,
  "notes" text,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_cms_publish_events_entity" ON "cms_publish_events" ("entity_type", "entity_id");

-- Sync existing published pages to status=published
UPDATE "pages" SET "status" = 'published' WHERE "is_published" = true AND "status" = 'draft';
