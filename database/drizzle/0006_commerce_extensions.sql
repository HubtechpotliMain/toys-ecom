ALTER TABLE "carts" ADD COLUMN IF NOT EXISTS "coupon_code" varchar(50);
ALTER TABLE "carts" ADD COLUMN IF NOT EXISTS "gift_message" text;
ALTER TABLE "carts" ADD COLUMN IF NOT EXISTS "special_instructions" text;
ALTER TABLE "carts" ADD COLUMN IF NOT EXISTS "gift_wrap" boolean DEFAULT false NOT NULL;

CREATE TABLE IF NOT EXISTS "cart_saved_items" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "cart_id" uuid NOT NULL REFERENCES "carts"("id") ON DELETE cascade,
  "variant_id" uuid NOT NULL REFERENCES "product_variants"("id"),
  "quantity" integer DEFAULT 1 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_cart_saved_variant" ON "cart_saved_items" ("cart_id","variant_id");
CREATE INDEX IF NOT EXISTS "idx_cart_saved_items_cart" ON "cart_saved_items" ("cart_id");

ALTER TABLE "wishlists" ADD COLUMN IF NOT EXISTS "share_token" varchar(64);
ALTER TABLE "wishlists" ADD COLUMN IF NOT EXISTS "is_public" boolean DEFAULT false NOT NULL;

ALTER TABLE "wishlist_items" ADD COLUMN IF NOT EXISTS "price_at_add" numeric(12, 2);
ALTER TABLE "wishlist_items" ADD COLUMN IF NOT EXISTS "notify_price_drop" boolean DEFAULT false NOT NULL;
ALTER TABLE "wishlist_items" ADD COLUMN IF NOT EXISTS "notify_back_in_stock" boolean DEFAULT false NOT NULL;
