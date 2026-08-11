CREATE TABLE IF NOT EXISTS "announcement_items" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "message" varchar(255) NOT NULL,
  "link_url" text,
  "open_in_new_tab" boolean NOT NULL DEFAULT false,
  "is_active" boolean NOT NULL DEFAULT true,
  "sort_order" integer NOT NULL DEFAULT 0,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  "deleted_at" timestamp with time zone
);

CREATE INDEX IF NOT EXISTS "idx_announcement_items_active_order"
  ON "announcement_items" ("is_active", "sort_order");

-- Seed default announcements so the bar is non-empty after migration
INSERT INTO "announcement_items" ("message", "sort_order", "is_active") VALUES
  ('🎁 Free Shipping on Eligible Orders', 0, true),
  ('🚚 Fast Delivery Across India',       1, true),
  ('💳 Cash on Delivery Available',       2, true),
  ('↩ Easy Returns',                      3, true)
ON CONFLICT DO NOTHING;
