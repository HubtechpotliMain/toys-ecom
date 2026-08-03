-- Variant lifecycle: soft disable + New/Active/Disabled without hard-delete.
ALTER TABLE "product_variants" ADD COLUMN IF NOT EXISTS "is_active" boolean DEFAULT true NOT NULL;
ALTER TABLE "product_variants" ADD COLUMN IF NOT EXISTS "lifecycle_status" varchar(20) DEFAULT 'new' NOT NULL;

UPDATE "product_variants"
SET "lifecycle_status" = CASE
  WHEN "is_active" = false THEN 'disabled'
  ELSE COALESCE(NULLIF("lifecycle_status", ''), 'active')
END
WHERE "deleted_at" IS NULL;
