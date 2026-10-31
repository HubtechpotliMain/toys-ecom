-- slug_history and the two redirects 0095 could not record.
--
-- slug_history was created only by 0031_seo_engine, which the production
-- journal skipped. Without it:
--   * GET /v1/seo/redirect answered 500 for every path that had no redirect
--     row, because its fallback queries slug_history;
--   * in 0095 the redirect insert shared a block with the slug_history insert,
--     so the failing history insert rolled the redirect back too, and
--     /categories/barbie-dolls answered 404 instead of a 301 to fashion-dolls.
-- The table is created here (same DDL as 0031; also guaranteed on every boot
-- by run-migrate.cjs) and the redirects are recorded again, each in its own
-- block so one failure cannot undo the other. Everything is idempotent.

CREATE TABLE IF NOT EXISTS "slug_history" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "entity_type" varchar(50) NOT NULL,
  "entity_id" uuid NOT NULL,
  "slug" varchar(500) NOT NULL,
  "redirected_to" varchar(500),
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_slug_history_entity" ON "slug_history" ("entity_type", "entity_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_slug_history_slug" ON "slug_history" ("slug");
--> statement-breakpoint

-- /categories/barbie-dolls -> /categories/fashion-dolls (renamed in 0095).
DO $$
BEGIN
  INSERT INTO redirects (from_path, to_path, status_code, is_active, notes)
  SELECT '/categories/barbie-dolls', '/categories/fashion-dolls', 301, true,
         'Migration 0095/0096: category renamed from the Barbie trademark'
  WHERE EXISTS (SELECT 1 FROM categories WHERE slug = 'fashion-dolls' AND deleted_at IS NULL)
    AND NOT EXISTS (SELECT 1 FROM categories WHERE slug = 'barbie-dolls' AND deleted_at IS NULL)
  ON CONFLICT (from_path) DO NOTHING;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING '0096 category redirect skipped: %', SQLERRM;
END $$;
--> statement-breakpoint
DO $$
BEGIN
  INSERT INTO slug_history (entity_type, entity_id, slug, redirected_to)
  SELECT 'category', c.id, 'barbie-dolls', '/categories/fashion-dolls'
  FROM categories c
  WHERE c.slug = 'fashion-dolls' AND c.deleted_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM categories WHERE slug = 'barbie-dolls' AND deleted_at IS NULL)
    AND NOT EXISTS (
      SELECT 1 FROM slug_history h
      WHERE h.entity_type = 'category' AND h.entity_id = c.id AND h.slug = 'barbie-dolls'
    );
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING '0096 category slug history skipped: %', SQLERRM;
END $$;
--> statement-breakpoint

-- /brands/khilona-junction%20 -> /brands/khilona-junction (slug trimmed in 0095).
DO $$
BEGIN
  INSERT INTO redirects (from_path, to_path, status_code, is_active, notes)
  SELECT '/brands/khilona-junction ', '/brands/khilona-junction', 301, true,
         'Migration 0095/0096: whitespace trimmed from brand slug'
  WHERE EXISTS (SELECT 1 FROM brands WHERE slug = 'khilona-junction' AND deleted_at IS NULL)
  ON CONFLICT (from_path) DO NOTHING;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING '0096 brand redirect skipped: %', SQLERRM;
END $$;
--> statement-breakpoint
DO $$
BEGIN
  INSERT INTO slug_history (entity_type, entity_id, slug, redirected_to)
  SELECT 'brand', b.id, 'khilona-junction ', '/brands/khilona-junction'
  FROM brands b
  WHERE b.slug = 'khilona-junction' AND b.deleted_at IS NULL
    AND NOT EXISTS (
      SELECT 1 FROM slug_history h
      WHERE h.entity_type = 'brand' AND h.entity_id = b.id AND h.slug = 'khilona-junction '
    );
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING '0096 brand slug history skipped: %', SQLERRM;
END $$;
