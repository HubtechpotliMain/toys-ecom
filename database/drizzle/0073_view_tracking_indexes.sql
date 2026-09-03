-- Move product-view tracking off the read path, and make the queries it does
-- run actually indexable.
--
-- Two problems this addresses:
--
-- 1. Every PDP view ran `UPDATE products SET view_count = view_count + 1` — a
--    row-level write lock on the widest table in the schema, on the hottest
--    *read* path. Concurrent viewers of the same product serialised on that
--    row, and each view produced a dead tuple, feeding table bloat and
--    autovacuum pressure across all eleven products indexes. Views are now
--    buffered in Redis and flushed in one batched statement, which needs no
--    schema change but makes the sort column below worth indexing.
--
-- 2. `recently_viewed` had no unique constraint, so recording a view was a
--    SELECT followed by an UPDATE-or-INSERT (a read-modify-write, and a race).
--    It also had no index supporting its actual query shape,
--    `WHERE user_id = $1 ORDER BY viewed_at DESC LIMIT 8` — the existing
--    (user_id, product_id) index cannot serve that ordering.

-- Partial uniques, because exactly one of user_id / guest_id is set per row and
-- a single unique over both would treat every NULL as distinct, deduplicating
-- nothing.
DELETE FROM "recently_viewed" a
 USING "recently_viewed" b
 WHERE a."user_id" IS NOT NULL
   AND a."user_id" = b."user_id"
   AND a."product_id" = b."product_id"
   AND a."viewed_at" < b."viewed_at";

DELETE FROM "recently_viewed" a
 USING "recently_viewed" b
 WHERE a."user_id" IS NULL
   AND a."guest_id" IS NOT NULL
   AND a."guest_id" = b."guest_id"
   AND a."product_id" = b."product_id"
   AND a."viewed_at" < b."viewed_at";

CREATE UNIQUE INDEX IF NOT EXISTS "uq_recently_viewed_user_product"
  ON "recently_viewed" ("user_id", "product_id")
  WHERE "user_id" IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "uq_recently_viewed_guest_product"
  ON "recently_viewed" ("guest_id", "product_id")
  WHERE "guest_id" IS NOT NULL;

-- Supports the read: filter by visitor, order by recency, stop after LIMIT.
CREATE INDEX IF NOT EXISTS "idx_recently_viewed_user_recent"
  ON "recently_viewed" ("user_id", "viewed_at" DESC)
  WHERE "user_id" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "idx_recently_viewed_guest_recent"
  ON "recently_viewed" ("guest_id", "viewed_at" DESC)
  WHERE "guest_id" IS NOT NULL;

-- Supports the retention sweep that keeps this table from growing forever
-- (one row per visitor per product, with no expiry before now).
CREATE INDEX IF NOT EXISTS "idx_recently_viewed_viewed_at"
  ON "recently_viewed" ("viewed_at");

-- `sort=popular` orders the product listing by view_count, which had no index
-- at all — so the sort the write above was paying for could never be served
-- efficiently anyway.
CREATE INDEX IF NOT EXISTS "idx_products_active_view_count"
  ON "products" ("is_active", "view_count" DESC)
  WHERE "deleted_at" IS NULL;

-- The category listing is the most common PLP shape: one category, newest
-- first. `idx_products_active_created` (added by the boot migration script)
-- covers the unfiltered case; this covers the filtered one.
CREATE INDEX IF NOT EXISTS "idx_products_category_active_created"
  ON "products" ("category_id", "is_active", "created_at" DESC)
  WHERE "deleted_at" IS NULL;

-- Same shape for the subcategory drill-down.
CREATE INDEX IF NOT EXISTS "idx_products_subcategory_active_created"
  ON "products" ("subcategory_id", "is_active", "created_at" DESC)
  WHERE "deleted_at" IS NULL AND "subcategory_id" IS NOT NULL;

-- Brand pages, same shape again.
CREATE INDEX IF NOT EXISTS "idx_products_brand_active_created"
  ON "products" ("brand_id", "is_active", "created_at" DESC)
  WHERE "deleted_at" IS NULL AND "brand_id" IS NOT NULL;

-- Price sort. The existing idx_products_base_price is a partial index whose
-- predicate includes status = 'published', which the storefront query never
-- filters on, so the planner cannot prove the predicate and never uses it.
CREATE INDEX IF NOT EXISTS "idx_products_active_price"
  ON "products" ("is_active", "base_price")
  WHERE "deleted_at" IS NULL;
