-- Separate the page DRAFT from the PUBLISHED snapshot the storefront serves.
--
-- Until now a page row held exactly one copy of its content. To avoid showing
-- half-written text publicly, PageEngineService.update() flipped
-- is_published = false / status = 'draft' whenever a published page was edited.
-- The storefront read filters on `is_published = true AND status = 'published'`,
-- so simply opening a live page in the editor and saving took it OFF the public
-- site — and because the admin's publish mutations had no error handling, a
-- failed re-publish left it dark with no warning.
--
-- These columns hold the copy publish() promotes. Drafts can now be edited and
-- saved freely without touching what customers see, and publish is a single
-- atomic draft -> published copy.
--
-- Backfill: every currently published page copies its live content into the
-- snapshot, so nothing changes for visitors at deploy time.
-- Additive only — no column is dropped and no row is deleted.

ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "published_title" varchar(255);
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "published_content" text;
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "published_blocks" jsonb;
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "published_excerpt" text;
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "published_cover_image_url" text;
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "published_meta_title" varchar(255);
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "published_meta_description" text;
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "has_unpublished_changes" boolean NOT NULL DEFAULT false;

-- Seed the snapshot from the live copy for anything already published.
UPDATE "pages"
SET "published_title" = "title",
    "published_content" = "content",
    "published_blocks" = "blocks",
    "published_excerpt" = "excerpt",
    "published_cover_image_url" = "cover_image_url",
    "published_meta_title" = "meta_title",
    "published_meta_description" = "meta_description"
WHERE "is_published" = true
  AND "published_content" IS NULL;

-- The storefront looks pages up by slug among published rows; make that a
-- covering lookup rather than a filter over the whole table.
CREATE INDEX IF NOT EXISTS "idx_pages_slug_published"
  ON "pages" ("slug") WHERE "deleted_at" IS NULL AND "is_published" = true;

-- Policies are read by slug on every storefront legal page and had no index
-- supporting that path (only idx_policies_type).
CREATE INDEX IF NOT EXISTS "idx_policies_slug_active"
  ON "policies" ("slug") WHERE "deleted_at" IS NULL AND "is_active" = true;

-- Blog detail reads filter by slug + is_published; same gap.
CREATE INDEX IF NOT EXISTS "idx_blogs_slug_published"
  ON "blogs" ("slug") WHERE "deleted_at" IS NULL AND "is_published" = true;
