-- Trusted Brands Junction — brand presentation fields + homepage brand items

ALTER TABLE "brands" ADD COLUMN IF NOT EXISTS "logo_dark_url" text;
ALTER TABLE "brands" ADD COLUMN IF NOT EXISTS "logo_light_url" text;
ALTER TABLE "brands" ADD COLUMN IF NOT EXISTS "banner_url" text;
ALTER TABLE "brands" ADD COLUMN IF NOT EXISTS "brand_color" varchar(32);
ALTER TABLE "brands" ADD COLUMN IF NOT EXISTS "category_badge" varchar(40);
ALTER TABLE "brands" ADD COLUMN IF NOT EXISTS "is_official_partner" boolean DEFAULT false NOT NULL;
ALTER TABLE "brands" ADD COLUMN IF NOT EXISTS "show_on_homepage" boolean DEFAULT false NOT NULL;

CREATE TABLE IF NOT EXISTS "homepage_brand_items" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "section_id" uuid NOT NULL REFERENCES "homepage_sections"("id") ON DELETE CASCADE,
  "brand_id" uuid NOT NULL REFERENCES "brands"("id") ON DELETE CASCADE,
  "row" integer DEFAULT 1 NOT NULL,
  "sort_order" integer DEFAULT 0 NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_homepage_brand_items_section_brand"
  ON "homepage_brand_items" ("section_id", "brand_id");

CREATE INDEX IF NOT EXISTS "idx_homepage_brand_items_section_row"
  ON "homepage_brand_items" ("section_id", "row", "sort_order");
