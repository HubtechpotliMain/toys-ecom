CREATE TABLE IF NOT EXISTS "banner_slots" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "name" varchar(255) NOT NULL,
  "position" varchar(64) DEFAULT 'hero' NOT NULL,
  "custom_position" integer,
  "layout" varchar(32) DEFAULT 'single' NOT NULL,
  "priority" integer DEFAULT 0 NOT NULL,
  "sort_order" integer DEFAULT 0 NOT NULL,
  "status" varchar(20) DEFAULT 'active' NOT NULL,
  "enable_train_sync" boolean DEFAULT false NOT NULL,
  "delay_after_train_ms" integer DEFAULT 0 NOT NULL,
  "slider_settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "device_visibility" jsonb DEFAULT '{"desktop":true,"tablet":true,"mobile":true}'::jsonb NOT NULL,
  "display_rules" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  "deleted_at" timestamptz
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "banner_items" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "slot_id" uuid NOT NULL REFERENCES "banner_slots"("id") ON DELETE cascade,
  "title" varchar(255),
  "subtitle" varchar(500),
  "description" text,
  "badge" varchar(100),
  "offer_tag" varchar(100),
  "discount_label" varchar(100),
  "desktop_image_url" text NOT NULL,
  "tablet_image_url" text,
  "mobile_image_url" text,
  "desktop_asset_id" uuid,
  "tablet_asset_id" uuid,
  "mobile_asset_id" uuid,
  "button1_text" varchar(100),
  "button1_link" text,
  "button2_text" varchar(100),
  "button2_link" text,
  "link_type" varchar(32) DEFAULT 'custom' NOT NULL,
  "link_target_id" uuid,
  "link_url" text,
  "open_in_new_tab" boolean DEFAULT false NOT NULL,
  "text_color" varchar(32),
  "overlay_color" varchar(32),
  "overlay_opacity" numeric(4, 2) DEFAULT '0.35',
  "text_align" varchar(20) DEFAULT 'center',
  "vertical_align" varchar(20) DEFAULT 'center',
  "cta_style" varchar(32) DEFAULT 'primary',
  "animation" varchar(32) DEFAULT 'fade',
  "sort_order" integer DEFAULT 0 NOT NULL,
  "status" varchar(20) DEFAULT 'active' NOT NULL,
  "starts_at" timestamptz,
  "ends_at" timestamptz,
  "impression_count" integer DEFAULT 0 NOT NULL,
  "click_count" integer DEFAULT 0 NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  "deleted_at" timestamptz
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_banner_slots_status_position" ON "banner_slots" ("status", "position", "sort_order");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_banner_slots_priority" ON "banner_slots" ("priority");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_banner_items_slot_order" ON "banner_items" ("slot_id", "sort_order");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_banner_items_status" ON "banner_items" ("status");
--> statement-breakpoint
-- Migrate legacy banners into a single Hero slot (one item per legacy row)
DO $$
DECLARE
  slot_uuid uuid;
  legacy_count integer;
  banners_exist boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'banners'
  ) INTO banners_exist;

  IF NOT banners_exist THEN
    RETURN;
  END IF;

  SELECT COUNT(*) INTO legacy_count FROM banners WHERE deleted_at IS NULL;
  IF legacy_count > 0 AND NOT EXISTS (SELECT 1 FROM banner_slots WHERE deleted_at IS NULL LIMIT 1) THEN
    INSERT INTO banner_slots (id, name, position, layout, sort_order, status, enable_train_sync)
    VALUES (gen_random_uuid(), 'Migrated Hero Banners', 'hero', 'slider', 0, 'active', false)
    RETURNING id INTO slot_uuid;

    INSERT INTO banner_items (
      slot_id, title, desktop_image_url, mobile_image_url, link_url, link_type,
      sort_order, status, starts_at, ends_at
    )
    SELECT
      slot_uuid,
      title,
      image_url,
      mobile_image_url,
      link_url,
      'custom',
      sort_order,
      CASE WHEN is_active THEN 'active' ELSE 'inactive' END,
      starts_at,
      ends_at
    FROM banners
    WHERE deleted_at IS NULL;
  END IF;
END $$;
--> statement-breakpoint
INSERT INTO "settings" ("id", "key", "value", "type", "description", "is_public", "created_at", "updated_at")
VALUES (
  gen_random_uuid(),
  'homepage.trainAnimation.enabled',
  'true',
  'boolean',
  'When true, homepage train arrival animation plays before train-synced banners',
  true,
  now(),
  now()
)
ON CONFLICT ("key") DO NOTHING;
--> statement-breakpoint
INSERT INTO "settings" ("id", "key", "value", "type", "description", "is_public", "created_at", "updated_at")
VALUES (
  gen_random_uuid(),
  'homepage.trainAnimation.defaultDelayMs',
  '0',
  'number',
  'Default delay after train arrival before showing synced banners (ms)',
  true,
  now(),
  now()
)
ON CONFLICT ("key") DO NOTHING;
