-- Migration 0010: Enterprise indexes and CHECK constraints
-- Applied after 0001_melted_harrier.sql

--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "chk_reviews_rating" CHECK ("rating" >= 1 AND "rating" <= 5);
--> statement-breakpoint
ALTER TABLE "inventory" ADD CONSTRAINT "chk_inventory_quantity" CHECK ("quantity" >= 0);
--> statement-breakpoint
ALTER TABLE "inventory" ADD CONSTRAINT "chk_inventory_reserved" CHECK ("reserved_quantity" >= 0);
--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "chk_products_base_price" CHECK ("base_price" >= 0);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_products_category_active" ON "products" ("category_id", "is_active") WHERE "deleted_at" IS NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_event_tracking_metadata_gin" ON "event_tracking" USING gin ("metadata");
