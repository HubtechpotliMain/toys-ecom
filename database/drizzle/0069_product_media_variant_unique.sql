-- product_media identity must include variant_id.
--
-- The old key (product_id, asset_id, role) treated a product-level gallery row
-- and the same asset assigned to a colour variant as the SAME row. Because the
-- admin wizard saves media with a full replace (DELETE then INSERT of every
-- row), assigning an existing image to a variant produced a duplicate-key
-- violation and the entire media save was rejected — so variant→image mappings
-- never persisted. Adding variant_id to the key makes each (asset, variant)
-- pair its own row, which is what the application has always written.
--
-- NULLS NOT DISTINCT keeps the product-level row (variant_id IS NULL) unique
-- too, preserving the guarantee the old index gave for untagged media.
-- Requires PostgreSQL 15+ (production runs 18.x).
--
-- Non-destructive: drops and recreates an index only. No table data is touched.

-- Collapse any duplicate rows that the old constraint could not see, keeping
-- the lowest id per (product, asset, role, variant). Under the old index such
-- duplicates could only exist for distinct variant_id values, so in practice
-- this deletes nothing; it is here so the CREATE UNIQUE INDEX cannot fail.
DELETE FROM "product_media" a
USING "product_media" b
WHERE a."id" > b."id"
  AND a."product_id" = b."product_id"
  AND a."asset_id" = b."asset_id"
  AND a."role" = b."role"
  AND a."variant_id" IS NOT DISTINCT FROM b."variant_id";

DROP INDEX IF EXISTS "uq_product_media_role";

CREATE UNIQUE INDEX IF NOT EXISTS "uq_product_media_role"
  ON "product_media" USING btree ("product_id", "asset_id", "role", "variant_id")
  NULLS NOT DISTINCT;
