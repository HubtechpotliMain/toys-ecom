-- ── Product lifecycle fields ──────────────────────────────────────────────────
-- Adds status, publishedAt, unpublishedChanges, archivedAt to the products table
-- to support the full publish lifecycle:
--   draft → pending_approval → approved → published → edit → unpublished changes → publish changes
-- Backward compatible: new columns default to sensible values for existing rows.

ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'draft' NOT NULL;
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "published_at" timestamp with time zone;
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "unpublished_changes" boolean DEFAULT false NOT NULL;
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "archived_at" timestamp with time zone;

CREATE INDEX IF NOT EXISTS "idx_products_status" ON "products" USING btree ("status");
CREATE INDEX IF NOT EXISTS "idx_products_unpublished_changes" ON "products" USING btree ("unpublished_changes");

-- Seed status for existing rows based on isActive (best-effort migration).
-- Products that are active get published; inactive get draft.
-- This does NOT overwrite publishedAt or archivedAt (already NULL for all existing rows).
UPDATE "products"
   SET "status" = CASE
                    WHEN "is_active" = true THEN 'published'
                    ELSE 'draft'
                 END
 WHERE "status" = 'draft';
