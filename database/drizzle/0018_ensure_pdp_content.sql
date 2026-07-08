-- Ensure PLM/catalog PDP content column exists (0005 was missing from journal historically)
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "pdp_content" jsonb;
