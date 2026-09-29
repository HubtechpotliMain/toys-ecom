#!/usr/bin/env node
/**
 * Create (or repair) the rule-driven "Offers" collection.
 *
 * /collections/offers is linked from the mobile discovery grid's "Offers 🔥"
 * tile, but no `offers` row has ever existed in `collections`, so the link led
 * to a Collection-Not-Found page. This inserts a `rule_based` collection whose
 * rules resolve through catalog.service.resolveRuleBasedProducts — no product
 * rows are curated by hand, so the page stays correct as prices change.
 *
 * Idempotent: re-running updates the existing row in place (including undoing a
 * soft-delete) and never touches products, orders or any other table.
 *
 * Usage:
 *   node database/scripts/ensure-offers-collection.mjs            # dry run
 *   CONFIRM=yes node database/scripts/ensure-offers-collection.mjs # apply
 */
import { readFileSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(resolve(__dirname, '../package.json'));

function loadEnv() {
  for (const rel of ['../../.env', '../.env']) {
    const envPath = resolve(__dirname, rel);
    if (!existsSync(envPath)) continue;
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
}

loadEnv();

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is required');
  process.exit(1);
}

/**
 * 20% is the floor that makes the page read as a genuine deals page rather than
 * "the catalogue again": at the time of writing 282 of 304 active products are
 * at 10%+ but only 116 are at 20%+. Change it in Admin → Collections → Offers,
 * not here — this script only seeds the initial value.
 */
const RULES = { minDiscountPercent: 20, inStock: true, sort: 'discount', limit: 60 };

async function main() {
  const postgres = require('postgres');
  const sql = postgres(url, { max: 1, prepare: false });

  try {
    const [existing] = await sql`
      SELECT id, name, is_active, deleted_at, collection_type, rules
      FROM collections WHERE slug = 'offers'
    `;

    const [{ matches }] = await sql`
      SELECT count(*)::int AS matches FROM products
      WHERE deleted_at IS NULL AND is_active = true
        AND compare_at_price IS NOT NULL
        AND ROUND((compare_at_price - base_price) / compare_at_price * 100) >= ${RULES.minDiscountPercent}
    `;

    console.log(
      JSON.stringify(
        { existing: existing ?? null, rules: RULES, productsMatchingRules: matches },
        null,
        2,
      ),
    );

    if (matches === 0) {
      console.error('Refusing to publish an Offers collection that would resolve to zero products.');
      process.exit(1);
    }

    if (process.env.CONFIRM !== 'yes') {
      console.log('\nDry run. Re-run with CONFIRM=yes to apply.');
      return;
    }

    if (existing) {
      await sql`
        UPDATE collections
        SET name = 'Offers & Deals',
            description = ${'Every toy currently discounted by ' + RULES.minDiscountPercent + '% or more at Khilona Junction.'},
            collection_type = 'rule_based',
            rules = ${sql.json(RULES)},
            is_active = true,
            deleted_at = NULL,
            updated_at = now()
        WHERE id = ${existing.id}
      `;
      console.log('Updated existing offers collection', existing.id);
    } else {
      const [{ max_sort }] = await sql`
        SELECT COALESCE(MAX(sort_order), 0) AS max_sort FROM collections WHERE deleted_at IS NULL
      `;
      const [row] = await sql`
        INSERT INTO collections (name, slug, description, collection_type, rules, is_active, sort_order)
        VALUES (
          'Offers & Deals',
          'offers',
          ${'Every toy currently discounted by ' + RULES.minDiscountPercent + '% or more at Khilona Junction.'},
          'rule_based',
          ${sql.json(RULES)},
          true,
          ${Number(max_sort) + 1}
        )
        RETURNING id
      `;
      console.log('Created offers collection', row.id);
    }

    console.log('Done. Purge the catalog cache so the storefront picks it up:');
    console.log('  node database/scripts/clear-catalog-cache.mjs');
  } finally {
    await sql.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
