ALTER TABLE "user_notifications" ADD COLUMN IF NOT EXISTS "read_at" timestamp with time zone;
ALTER TABLE "user_notifications" ADD COLUMN IF NOT EXISTS "deleted_at" timestamp with time zone;

CREATE INDEX IF NOT EXISTS "idx_user_notifications_inbox"
  ON "user_notifications" ("user_id", "created_at" DESC)
  WHERE "deleted_at" IS NULL;

CREATE INDEX IF NOT EXISTS "idx_user_notifications_type"
  ON "user_notifications" ("user_id", "type", "created_at" DESC)
  WHERE "deleted_at" IS NULL;

CREATE TABLE IF NOT EXISTS "review_reports" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "review_id" uuid NOT NULL REFERENCES "reviews"("id") ON DELETE CASCADE,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "reason" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_review_reports_review" ON "review_reports" ("review_id");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_reviews_user_product_active"
  ON "reviews" ("user_id", "product_id")
  WHERE "deleted_at" IS NULL;

ALTER TABLE "reviews" ADD COLUMN IF NOT EXISTS "is_anonymous" boolean DEFAULT false NOT NULL;

CREATE TABLE IF NOT EXISTS "product_co_purchases" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "product_a" uuid NOT NULL REFERENCES "products"("id") ON DELETE CASCADE,
  "product_b" uuid NOT NULL REFERENCES "products"("id") ON DELETE CASCADE,
  "pair_count" integer NOT NULL DEFAULT 0,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "uq_product_co_purchases_pair" UNIQUE ("product_a", "product_b")
);

CREATE INDEX IF NOT EXISTS "idx_product_co_purchases_a" ON "product_co_purchases" ("product_a", "pair_count" DESC);

CREATE TABLE IF NOT EXISTS "product_sales_daily" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "product_id" uuid NOT NULL REFERENCES "products"("id") ON DELETE CASCADE,
  "date" date NOT NULL,
  "units" integer NOT NULL DEFAULT 0,
  "revenue" numeric(12, 2) NOT NULL DEFAULT '0',
  "views" integer NOT NULL DEFAULT 0,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "uq_product_sales_daily" UNIQUE ("product_id", "date")
);

CREATE INDEX IF NOT EXISTS "idx_product_sales_daily_date" ON "product_sales_daily" ("date", "units" DESC);

CREATE INDEX IF NOT EXISTS "idx_order_items_variant" ON "order_items" ("variant_id");
