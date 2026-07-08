-- Ensure soft-delete audit column exists on DAM tables (schema has deletedBy; 0012/0017 omitted it)
ALTER TABLE "media_folders" ADD COLUMN IF NOT EXISTS "deleted_by" uuid;
ALTER TABLE "media_assets" ADD COLUMN IF NOT EXISTS "deleted_by" uuid;
ALTER TABLE "media_collections" ADD COLUMN IF NOT EXISTS "deleted_by" uuid;
ALTER TABLE "media_assets" ADD COLUMN IF NOT EXISTS "status" varchar(30) NOT NULL DEFAULT 'active';
