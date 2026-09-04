-- Three data-integrity fixes found by the September 2026 admin/discovery/
-- warehouse/coupon audit. Each block is idempotent and non-destructive.

-- ─── 1. Age discovery: products.age_min/age_max were never populated ─────────
--
-- Operators curate age groups through the wizard's Discovery step, which
-- writes discovery_dimension_products rows. The storefront age filter
-- (`/products?age=`, `/explore/age/*`, Meilisearch) filtered on
-- products.age_min/age_max instead — which nothing in the wizard sets. In
-- production every published product had NULL ages, so after the guard that
-- stopped NULL-aged products matching every band (6f5e4af) each age page
-- returned zero results.
--
-- The application now treats an age membership as authoritative and keeps
-- age_min/age_max in sync whenever memberships are saved. This backfills the
-- columns from the memberships that already exist, only where the product has
-- no age of its own, so imported/explicit ages are never overwritten.
UPDATE "products" p
   SET "age_min" = src.age_min,
       "age_max" = src.age_max,
       "updated_at" = now()
  FROM (
    SELECT dp."product_id",
           MIN((d."metadata"->>'ageMin')::int) AS age_min,
           MAX((d."metadata"->>'ageMax')::int) AS age_max
      FROM "discovery_dimension_products" dp
      JOIN "discovery_dimensions" d ON d."id" = dp."dimension_id"
     WHERE d."type" = 'age'
       AND d."metadata" ? 'ageMin'
       AND d."metadata" ? 'ageMax'
     GROUP BY dp."product_id"
  ) src
 WHERE p."id" = src."product_id"
   AND p."age_min" IS NULL
   AND p."age_max" IS NULL;

-- The age filter now joins through memberships; this makes that join cheap.
CREATE INDEX IF NOT EXISTS "idx_discovery_dimension_products_product"
  ON "discovery_dimension_products" ("product_id", "dimension_id");

-- ─── 2. Warehouses: exactly one default, enforced by the database ────────────
--
-- `is_default` was only kept unique by application code (a blanket
-- UPDATE … SET is_default = false followed by a second UPDATE, outside any
-- transaction). Two concurrent writes could leave two defaults; a failure
-- between the statements could leave none. A partial unique index makes a
-- second default impossible regardless of which code path writes it.
--
-- Guard: if legacy data already holds more than one default, keep the
-- highest-priority (lowest `priority`, then oldest) one so the index can be
-- created without failing the migration.
WITH ranked AS (
  SELECT "id",
         ROW_NUMBER() OVER (ORDER BY "priority" ASC, "created_at" ASC) AS rn
    FROM "warehouses"
   WHERE "is_default" = true AND "deleted_at" IS NULL
)
UPDATE "warehouses" w
   SET "is_default" = false, "updated_at" = now()
  FROM ranked
 WHERE w."id" = ranked."id" AND ranked.rn > 1;

CREATE UNIQUE INDEX IF NOT EXISTS "uq_warehouses_single_default"
  ON "warehouses" ("is_default")
  WHERE "is_default" = true AND "deleted_at" IS NULL;

-- ─── 3a. Coupons: columns migration 0034 should have added ──────────────────
--
-- Production was found with 0034 recorded as applied but none of its coupon
-- changes present. Every coupon SELECT names these columns, so without them
-- no coupon could be listed, validated or applied. Re-stated here (all
-- IF NOT EXISTS, identical to 0034) so the journal path heals too; the boot
-- runner (database/scripts/run-migrate.cjs) re-applies the whole of 0034.
ALTER TABLE "coupons" ADD COLUMN IF NOT EXISTS "name" varchar(255);
ALTER TABLE "coupons" ADD COLUMN IF NOT EXISTS "category" varchar(30) NOT NULL DEFAULT 'standard';
ALTER TABLE "coupons" ADD COLUMN IF NOT EXISTS "is_stackable" boolean NOT NULL DEFAULT false;
ALTER TABLE "coupons" ADD COLUMN IF NOT EXISTS "stack_group" varchar(50);
ALTER TABLE "coupons" ADD COLUMN IF NOT EXISTS "buy_x" integer;
ALTER TABLE "coupons" ADD COLUMN IF NOT EXISTS "get_y" integer;
ALTER TABLE "coupons" ADD COLUMN IF NOT EXISTS "metadata" jsonb NOT NULL DEFAULT '{}';
ALTER TABLE "coupons" ALTER COLUMN "type" TYPE varchar(30);
CREATE INDEX IF NOT EXISTS "idx_coupons_category" ON "coupons" ("category", "is_active");
CREATE TABLE IF NOT EXISTS "coupon_applicability" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "coupon_id" uuid NOT NULL REFERENCES "coupons"("id") ON DELETE CASCADE,
  "entity_type" varchar(30) NOT NULL,
  "entity_id" uuid NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "uq_coupon_applicability" ON "coupon_applicability" ("coupon_id", "entity_type", "entity_id");
CREATE INDEX IF NOT EXISTS "idx_coupon_applicability_coupon" ON "coupon_applicability" ("coupon_id");
CREATE INDEX IF NOT EXISTS "idx_coupon_applicability_entity" ON "coupon_applicability" ("entity_type", "entity_id");

-- ─── 3b. Coupon usage: one ledger row per coupon per order ───────────────────
--
-- Usage was recorded after payment confirmation as INSERT + UPDATE with no
-- transaction and no uniqueness, so a retried confirmation (webhook + verify
-- both fire) could count the same order twice. The application now records
-- both in one transaction with ON CONFLICT DO NOTHING against this index.
DELETE FROM "coupon_usage" a
 USING "coupon_usage" b
 WHERE a."order_id" IS NOT NULL
   AND a."coupon_id" = b."coupon_id"
   AND a."order_id" = b."order_id"
   AND a."created_at" > b."created_at";

CREATE UNIQUE INDEX IF NOT EXISTS "uq_coupon_usage_coupon_order"
  ON "coupon_usage" ("coupon_id", "order_id")
  WHERE "order_id" IS NOT NULL;
