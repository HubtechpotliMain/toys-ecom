import { sql } from 'drizzle-orm';
import { createDatabase } from '../index';
import { getDatabaseUrl } from '../load-env';

/**
 * One-time PIM backfill (idempotent).
 * Copies existing product data into the new PIM tables so nothing breaks and
 * the storefront keeps working while the new system becomes the source of truth.
 *
 * Run: pnpm --filter @repo/database exec tsx src/seeds/12-pim-backfill.ts
 */
async function backfill() {
  const { db, client } = createDatabase(getDatabaseUrl());
  console.log('[pim-backfill] starting');

  // 1. product_seo from products meta columns
  const seo = await db.execute(sql`
    INSERT INTO product_seo (product_id, meta_title, meta_description, canonical_url, og_image_url, generated_by_ai, locale, created_at, updated_at)
    SELECT id, meta_title, meta_description, canonical_url, og_image_url, false, 'en', now(), now()
    FROM products
    ON CONFLICT (product_id) DO NOTHING
  `);
  console.log('[pim-backfill] product_seo rows:', seo.count ?? 'ok');

  // 2. product_content from products.pdp_content JSON (best-effort mapping)
  const content = await db.execute(sql`
    INSERT INTO product_content (product_id, section, items, locale, sort_order, generated_by_ai, created_at, updated_at)
    SELECT id, 'key_features', COALESCE(pdp_content->'highlights', '[]'::jsonb), 'en', 0, false, now(), now()
    FROM products
    WHERE pdp_content ? 'highlights'
    ON CONFLICT (product_id, section, locale) DO NOTHING
  `);
  console.log('[pim-backfill] product_content(key_features):', content.count ?? 'ok');

  await db.execute(sql`
    INSERT INTO product_content (product_id, section, items, locale, sort_order, generated_by_ai, created_at, updated_at)
    SELECT id, 'learning_benefits', COALESCE(pdp_content->'developmentBenefits', '[]'::jsonb), 'en', 1, false, now(), now()
    FROM products
    WHERE pdp_content ? 'developmentBenefits'
    ON CONFLICT (product_id, section, locale) DO NOTHING
  `);
  await db.execute(sql`
    INSERT INTO product_content (product_id, section, items, locale, sort_order, generated_by_ai, created_at, updated_at)
    SELECT id, 'why_parents_love', COALESCE(pdp_content->'parentHighlights', '[]'::jsonb), 'en', 2, false, now(), now()
    FROM products
    WHERE pdp_content ? 'parentHighlights'
    ON CONFLICT (product_id, section, locale) DO NOTHING
  `);
  await db.execute(sql`
    INSERT INTO product_content (product_id, section, items, locale, sort_order, generated_by_ai, created_at, updated_at)
    SELECT id, 'whats_included', COALESCE(pdp_content->'boxContents', '[]'::jsonb), 'en', 3, false, now(), now()
    FROM products
    WHERE pdp_content ? 'boxContents'
    ON CONFLICT (product_id, section, locale) DO NOTHING
  `);
  await db.execute(sql`
    INSERT INTO product_content (product_id, section, items, locale, sort_order, generated_by_ai, created_at, updated_at)
    SELECT id, 'faqs', COALESCE(pdp_content->'faqs', '[]'::jsonb), 'en', 4, false, now(), now()
    FROM products
    WHERE pdp_content ? 'faqs'
    ON CONFLICT (product_id, section, locale) DO NOTHING
  `);
  console.log('[pim-backfill] product_content sections mapped');

  // 3. pim_product_extensions — default row per product so new system has an anchor
  const ext = await db.execute(sql`
    INSERT INTO pim_product_extensions (product_id, visibility, created_at, updated_at)
    SELECT id, 'catalog_search', now(), now()
    FROM products
    ON CONFLICT (product_id) DO NOTHING
  `);
  console.log('[pim-backfill] pim_product_extensions rows:', ext.count ?? 'ok');

  console.log('[pim-backfill] done. Run intelligence compute per product via API: POST /admin/pim/products/:id/intelligence/compute');
  await client.end();
}

backfill().catch((err) => {
  console.error('[pim-backfill] failed:', err);
  process.exit(1);
});
