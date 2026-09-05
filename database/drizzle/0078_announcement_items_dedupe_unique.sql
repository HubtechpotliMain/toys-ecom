-- Announcement bar: stop duplicate rows at the database.
--
-- Root cause (Sept 2026): database/scripts/run-migrate.cjs runs on every API
-- boot and re-inserted the four default announcements each time, relying on
-- ON CONFLICT DO NOTHING against a table that has no unique constraint — so
-- the conflict clause never fired. Production accumulated 21 copies of each
-- default (85 live rows) and the storefront ticker repeated them.
--
-- 1. Soft-delete exact live duplicates (same message after trim + lower-case),
--    keeping the OLDEST row of each group so its id, sort order and link stay
--    stable. Soft delete only: rows keep their data and can be restored by
--    clearing deleted_at. Distinct messages are untouched.
-- 2. Add a partial unique index on the normalised message for live rows, so
--    neither the boot seed nor the admin API can create the same announcement
--    twice. Soft-deleted rows are excluded, so deleting and re-creating an
--    announcement still works.
--
-- Idempotent: re-running finds no duplicates and IF NOT EXISTS skips the index.

UPDATE "announcement_items" AS a
SET "deleted_at" = now(), "updated_at" = now(), "is_active" = false
WHERE a."deleted_at" IS NULL
  AND EXISTS (
    SELECT 1 FROM "announcement_items" AS keep
    WHERE keep."deleted_at" IS NULL
      AND lower(btrim(keep."message")) = lower(btrim(a."message"))
      AND (keep."created_at" < a."created_at"
           OR (keep."created_at" = a."created_at" AND keep."id" < a."id"))
  );
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_announcement_items_live_message"
  ON "announcement_items" (lower(btrim("message")))
  WHERE "deleted_at" IS NULL;
