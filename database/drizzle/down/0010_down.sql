-- Rollback 0010_indexes
DROP INDEX IF EXISTS "idx_event_tracking_metadata_gin";
DROP INDEX IF EXISTS "idx_products_category_active";
ALTER TABLE "products" DROP CONSTRAINT IF EXISTS "chk_products_base_price";
ALTER TABLE "inventory" DROP CONSTRAINT IF EXISTS "chk_inventory_reserved";
ALTER TABLE "inventory" DROP CONSTRAINT IF EXISTS "chk_inventory_quantity";
ALTER TABLE "reviews" DROP CONSTRAINT IF EXISTS "chk_reviews_rating";
