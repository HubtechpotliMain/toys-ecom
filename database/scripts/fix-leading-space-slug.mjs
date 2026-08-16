#!/usr/bin/env node
/**
 * Fix one confirmed catalog defect: a leading-space product slug.
 *
 * Product: "Range Rover Diecast SUV Model - 1:32 Scale"
 * ID:      66afc0ed-7305-459b-ba6e-285bb7af03bc
 *
 * Confirmed live consequences (2026-08-16):
 *   - The clean URL /products/range-rover-die-cast-suv-model-132-scale
 *     returns HTTP 200 with "Product Not Found" (exact-slug-match lookup
 *     fails against the space-prefixed stored value) — a soft-404.
 *   - The product is only reachable via the %20-prefixed URL, and its
 *     canonical tag self-references that same malformed URL.
 *   - The sitemap contains a literal unencoded space in <loc>.
 *
 * This script targets ONLY this one product, by exact ID — it does not
 * touch any other row. It does NOT wire up redirect *resolution*
 * (confirmed: nothing in apps/web/middleware.ts or the product page
 * currently consults the `redirects` table at request time — that's a
 * separate, larger gap, not fixed here to keep this change narrowly
 * scoped). It still records the slug history + redirect rows, matching
 * the existing pattern in apps/api SlugManagerService.onSlugChange(), so
 * the data is consistent with how slug changes are meant to work if/when
 * redirect resolution gets wired up.
 *
 * Once the slug itself is clean, no separate canonical fix is needed —
 * apps/web/lib/seo-engine.ts's productMeta() builds the fallback canonical
 * from product.slug directly, so a clean slug produces a clean canonical.
 * The old %20-prefixed URL will correctly return a real 404 after this
 * change (not a redirect) unless resolution is wired up separately.
 *
 * Usage:
 *   node database/scripts/fix-leading-space-slug.mjs
 *   CONFIRM=yes node database/scripts/fix-leading-space-slug.mjs
 */
import { readFileSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(resolve(__dirname, '../package.json'));

function loadEnv() {
  const envPath = resolve(__dirname, '../../.env');
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, 'utf-8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!process.env[key]) process.env[key] = value;
  }
}

loadEnv();

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is required');
  process.exit(1);
}

const PRODUCT_ID = '66afc0ed-7305-459b-ba6e-285bb7af03bc';
const SITE = (process.env.NEXT_PUBLIC_SITE_URL || 'https://khilonajunction.com').replace(/\/$/, '');

async function main() {
  const postgres = require('postgres');
  const sql = postgres(url, { max: 1, prepare: false });

  try {
    const rows = await sql`
      SELECT id, name, slug, canonical_url
      FROM products
      WHERE id = ${PRODUCT_ID} AND deleted_at IS NULL
    `;
    const product = rows[0];
    if (!product) {
      console.error(`Product ${PRODUCT_ID} not found (or deleted) — refusing to proceed.`);
      process.exit(1);
    }

    const oldSlug = product.slug;
    const newSlug = oldSlug.trim();

    const before = {
      productId: product.id,
      productName: product.name,
      oldSlug,
      canonicalBefore: `${SITE}/products/${encodeURIComponent(oldSlug)}`, // what actually rendered live
    };

    if (oldSlug === newSlug) {
      console.log('Slug already clean — nothing to do.', JSON.stringify(before, null, 2));
      return;
    }

    const after = {
      newSlug,
      canonicalAfter: `${SITE}/products/${newSlug}`,
    };

    console.log('BEFORE:', JSON.stringify(before, null, 2));
    console.log('AFTER (proposed):', JSON.stringify(after, null, 2));

    // Refuse if the clean slug is already taken by a different product —
    // would violate the unique index and silently pick the wrong product.
    const collision = await sql`
      SELECT id FROM products WHERE slug = ${newSlug} AND id != ${PRODUCT_ID} AND deleted_at IS NULL
    `;
    if (collision.length) {
      console.error(`Refusing: slug "${newSlug}" is already used by product ${collision[0].id}.`);
      process.exit(1);
    }

    if (process.env.CONFIRM !== 'yes') {
      console.log('Dry run only. Re-run with CONFIRM=yes to apply.');
      return;
    }

    const oldPath = `/products/${oldSlug}`;
    const newPath = `/products/${newSlug}`;

    const existingTables = await sql`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name IN ('slug_history', 'redirects')
    `;
    const tableNames = new Set(existingTables.map((r) => r.table_name));
    if (!tableNames.has('slug_history')) {
      console.warn('slug_history table not found in this database — skipping history record (schema drift from repo, not fixed here).');
    }
    if (!tableNames.has('redirects')) {
      console.warn('redirects table not found in this database — skipping redirect record.');
    }

    await sql.begin(async (tx) => {
      await tx`
        UPDATE products
        SET slug = ${newSlug}, canonical_url = ${after.canonicalAfter}, updated_at = NOW()
        WHERE id = ${PRODUCT_ID}
      `;

      // Mirror SlugManagerService.onSlugChange() — history + redirect record,
      // for data consistency with how slug changes work elsewhere. Redirect
      // *resolution* is not wired into request handling yet (see header).
      // Both are skipped gracefully if the table doesn't exist in this DB.
      if (tableNames.has('slug_history')) {
        await tx`
          INSERT INTO slug_history (entity_type, entity_id, slug, redirected_to)
          VALUES ('product', ${PRODUCT_ID}, ${oldSlug}, ${newPath})
        `;
      }
      if (tableNames.has('redirects')) {
        const existingRedirect = await tx`SELECT id FROM redirects WHERE from_path = ${oldPath}`;
        if (!existingRedirect.length) {
          // Only core columns — this production redirects table predates
          // notes/hit_count/last_hit_at present in the repo's schema.
          await tx`
            INSERT INTO redirects (from_path, to_path, status_code, is_active)
            VALUES (${oldPath}, ${newPath}, 301, true)
          `;
        }
      }
    });

    const verify = await sql`SELECT slug, canonical_url FROM products WHERE id = ${PRODUCT_ID}`;
    console.log('Applied. Current row:', JSON.stringify(verify[0], null, 2));
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
