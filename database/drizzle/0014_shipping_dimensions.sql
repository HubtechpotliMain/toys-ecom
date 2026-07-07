-- Phase 6.2 — Shipping dimensions & flags (variant-level)

ALTER TABLE "product_variants"
  ADD COLUMN IF NOT EXISTS "length_cm" numeric(8, 2),
  ADD COLUMN IF NOT EXISTS "width_cm" numeric(8, 2),
  ADD COLUMN IF NOT EXISTS "height_cm" numeric(8, 2),
  ADD COLUMN IF NOT EXISTS "package_type" varchar(40),
  ADD COLUMN IF NOT EXISTS "is_fragile" boolean DEFAULT false NOT NULL,
  ADD COLUMN IF NOT EXISTS "cod_available" boolean DEFAULT true NOT NULL;

