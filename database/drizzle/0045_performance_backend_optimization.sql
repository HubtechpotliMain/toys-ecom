-- Document 017 Phase 17.2 — Backend optimization indexes

CREATE INDEX IF NOT EXISTS "idx_products_published_list"
  ON "products" ("status", "is_active", "updated_at" DESC)
  WHERE "deleted_at" IS NULL;

CREATE INDEX IF NOT EXISTS "idx_products_base_price"
  ON "products" ("base_price")
  WHERE "deleted_at" IS NULL AND "is_active" = true AND "status" = 'published';

CREATE INDEX IF NOT EXISTS "idx_products_category_status"
  ON "products" ("category_id", "status", "is_active")
  WHERE "deleted_at" IS NULL;

CREATE INDEX IF NOT EXISTS "idx_brands_slug_active"
  ON "brands" ("slug")
  WHERE "deleted_at" IS NULL;

CREATE INDEX IF NOT EXISTS "idx_collections_slug_active"
  ON "collections" ("slug")
  WHERE "deleted_at" IS NULL;
