#!/usr/bin/env node
/**
 * Remove seeded demo catalog products from the database.
 *
 * Matches slug 'demo-product-%' or name 'Demo Product %'.
 * Soft-deletes products and cleans cart/wishlist rows for their variants.
 *
 * Usage:
 *   node database/scripts/purge-demo-products.mjs
 *   CONFIRM=yes node database/scripts/purge-demo-products.mjs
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

async function main() {
  const postgres = require('postgres');
  const sql = postgres(url, { max: 1, prepare: false });

  try {
    const demos = await sql`
      SELECT id, name, slug, is_active, deleted_at
      FROM products
      WHERE deleted_at IS NULL
        AND (
          slug LIKE 'demo-product-%'
          OR name LIKE 'Demo Product %'
        )
      ORDER BY slug
    `;

    console.log(JSON.stringify({ found: demos.length, sample: demos.slice(0, 5) }, null, 2));

    if (demos.length === 0) {
      console.log('No active demo products found.');
      return;
    }

    if (process.env.CONFIRM !== 'yes' && process.env.CI !== 'true') {
      console.log('Dry run only. Re-run with CONFIRM=yes to apply.');
      return;
    }

    const ids = demos.map((d) => d.id);

    await sql.begin(async (tx) => {
      const variants = await tx`
        SELECT id FROM product_variants
        WHERE product_id = ANY(${ids}::uuid[])
      `;
      const variantIds = variants.map((v) => v.id);

      if (variantIds.length) {
        await tx`DELETE FROM cart_items WHERE variant_id = ANY(${variantIds}::uuid[])`;
        await tx`DELETE FROM cart_saved_items WHERE variant_id = ANY(${variantIds}::uuid[])`;
        await tx`DELETE FROM wishlist_items WHERE variant_id = ANY(${variantIds}::uuid[])`;
        await tx`
          DELETE FROM order_items
          WHERE variant_id = ANY(${variantIds}::uuid[])
            AND order_id IN (
              SELECT id FROM orders WHERE order_number LIKE 'ORD-1000%'
            )
        `;
        await tx`
          DELETE FROM orders
          WHERE order_number LIKE 'ORD-1000%'
            AND NOT EXISTS (
              SELECT 1 FROM order_items oi WHERE oi.order_id = orders.id
            )
        `;
      }

      const updated = await tx`
        UPDATE products
        SET
          is_active = false,
          is_featured = false,
          deleted_at = NOW(),
          updated_at = NOW()
        WHERE id = ANY(${ids}::uuid[])
          AND deleted_at IS NULL
        RETURNING id, slug
      `;

      console.log(
        JSON.stringify(
          { softDeleted: updated.length, slugs: updated.map((u) => u.slug) },
          null,
          2,
        ),
      );
    });

    const remaining = await sql`
      SELECT COUNT(*)::int AS count
      FROM products
      WHERE deleted_at IS NULL
        AND (slug LIKE 'demo-product-%' OR name LIKE 'Demo Product %')
    `;
    const live = await sql`
      SELECT COUNT(*)::int AS count
      FROM products
      WHERE deleted_at IS NULL AND is_active = true
    `;

    console.log(
      JSON.stringify(
        {
          remainingDemoActive: remaining[0]?.count ?? 0,
          activeProductsLeft: live[0]?.count ?? 0,
          ok: (remaining[0]?.count ?? 0) === 0,
        },
        null,
        2,
      ),
    );
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
