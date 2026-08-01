-- ADR-011: upload completeness
ALTER TABLE "product_variants" ADD COLUMN IF NOT EXISTS "mpn" varchar(100);
ALTER TABLE "product_specifications" ADD COLUMN IF NOT EXISTS "spec_group" varchar(100);
