-- Choose Your Adventure — lifestyle campaign cards on homepage

CREATE TABLE IF NOT EXISTS "homepage_adventure_items" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "section_id" uuid NOT NULL REFERENCES "homepage_sections"("id") ON DELETE CASCADE,
  "desktop_image_url" text,
  "mobile_image_url" text,
  "title" varchar(120) NOT NULL,
  "subtitle" varchar(200),
  "badge" varchar(40),
  "cta_label" varchar(40) DEFAULT 'Explore' NOT NULL,
  "href" text,
  "collection_id" uuid REFERENCES "collections"("id") ON DELETE SET NULL,
  "sort_order" integer DEFAULT 0 NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "starts_at" timestamptz,
  "ends_at" timestamptz,
  "overlay_opacity" integer DEFAULT 70 NOT NULL,
  "text_position" varchar(16) DEFAULT 'bottom' NOT NULL,
  "accent_color" varchar(32),
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_homepage_adventure_items_section_order"
  ON "homepage_adventure_items" ("section_id", "sort_order");
