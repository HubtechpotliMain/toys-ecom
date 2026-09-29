-- cms_publish_events was created without `updated_at`, but the Drizzle model
-- declares `...timestamps` (created_at + updated_at). Drizzle lists every mapped
-- column in an INSERT — defaulted ones as `default` — so every insert emitted
--   insert into "cms_publish_events" (..., "created_at", "updated_at") values (..., default, default)
-- and Postgres rejected it with
--   column "updated_at" of relation "cms_publish_events" does not exist.
--
-- That insert is the second statement of the publish transaction in
-- CmsRepository.transitionPageAtomic, so the whole transaction rolled back and
-- every CMS page publish / unpublish / review transition returned HTTP 500 with
-- the page left in its previous status. The table had zero rows as a result.
--
-- Additive and non-destructive: existing rows get now() for updated_at.
ALTER TABLE "cms_publish_events"
  ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
