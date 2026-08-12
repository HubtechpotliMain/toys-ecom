-- 0066_cms_merchandising_sections
-- Adds generic CMS content sections + items for the merchandising/content section builder.
-- Age groups reuse the existing discovery_dimensions table (type='age_group').

CREATE TABLE IF NOT EXISTS "content_sections" (
  "id"               uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "name"             varchar(255) NOT NULL,
  "slug"             varchar(255) NOT NULL,
  "type"             varchar(64) NOT NULL,
  "title"            varchar(255),
  "subtitle"         varchar(500),
  "description"      text,
  "placement"        varchar(64) NOT NULL DEFAULT 'homepage',
  "status"           varchar(30) NOT NULL DEFAULT 'draft',
  "sort_order"       integer NOT NULL DEFAULT 0,
  "start_at"         timestamp with time zone,
  "end_at"           timestamp with time zone,
  "config"           jsonb NOT NULL DEFAULT '{}',
  "background_style" jsonb NOT NULL DEFAULT '{}',
  "created_at"       timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at"       timestamp with time zone NOT NULL DEFAULT now(),
  "deleted_at"       timestamp with time zone
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_content_sections_slug"
  ON "content_sections" ("slug")
  WHERE "deleted_at" IS NULL;

CREATE INDEX IF NOT EXISTS "idx_content_sections_placement_status"
  ON "content_sections" ("placement", "status", "sort_order");

CREATE INDEX IF NOT EXISTS "idx_content_sections_type"
  ON "content_sections" ("type");

CREATE INDEX IF NOT EXISTS "idx_content_sections_schedule"
  ON "content_sections" ("start_at", "end_at");

-- ─── Content Section Items ────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS "content_section_items" (
  "id"                    uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "section_id"            uuid NOT NULL REFERENCES "content_sections"("id") ON DELETE CASCADE,
  "title"                 varchar(255),
  "subtitle"              varchar(500),
  "badge"                 varchar(100),
  "image_url"             text,
  "mobile_image_url"      text,
  "image_asset_id"        uuid,
  "mobile_image_asset_id" uuid,
  "destination_type"      varchar(30),
  "destination_id"        uuid,
  "custom_url"            text,
  "open_in_new_tab"       boolean NOT NULL DEFAULT false,
  "sort_order"            integer NOT NULL DEFAULT 0,
  "is_active"             boolean NOT NULL DEFAULT true,
  "metadata"              jsonb NOT NULL DEFAULT '{}',
  "created_at"            timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at"            timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "idx_content_section_items_section_order"
  ON "content_section_items" ("section_id", "sort_order");

CREATE INDEX IF NOT EXISTS "idx_content_section_items_active"
  ON "content_section_items" ("section_id", "is_active");

CREATE INDEX IF NOT EXISTS "idx_content_section_items_dest"
  ON "content_section_items" ("destination_type", "destination_id");
