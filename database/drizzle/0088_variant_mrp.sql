-- ── Variant pricing: MRP and cost price ─────────────────────────────────────
-- product_variants.mrp was referenced in code but the column did not exist,
-- causing silent failures when admins tried to set MRP or cost price.
-- Also adds an index for inventory cost lookups.

ALTER TABLE "product_variants" ADD COLUMN IF NOT EXISTS "mrp" numeric(12,2);
ALTER TABLE "product_variants" ADD COLUMN IF NOT EXISTS "cost_price" numeric(12,2);

CREATE INDEX IF NOT EXISTS "idx_variants_product_id" ON "product_variants" USING btree ("product_id");
