#!/usr/bin/env node
/**
 * Read-only audit: exports all active products with their current age_min/age_max
 * values so the catalog team can review and fill in the correct ages from product
 * packaging/manufacturer specs.
 *
 * Output: age-data-audit.csv (one row per product)
 *
 * Columns:
 *   id          — product UUID (use this as the update key)
 *   slug        — URL slug
 *   name        — product display name
 *   category    — category name (blank if uncategorised)
 *   age_min_db  — current age_min in months (empty = NULL)
 *   age_max_db  — current age_max in months (empty = NULL)
 *   age_min_months  — FILL IN: minimum age in months from packaging
 *   age_max_months  — FILL IN: maximum age in months from packaging (999 = no upper limit)
 *   notes       — FILL IN: optional free-text notes (source of the age data, etc.)
 *
 * Usage:
 *   node database/scripts/audit-age-data.mjs
 *
 * Writes: age-data-audit.csv in the project root.
 * DOES NOT modify any database rows.
 */
import { readFileSync, existsSync, writeFileSync } from 'fs';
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

function escapeCsv(value) {
  if (value == null) return '';
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

async function main() {
  const postgres = require('postgres');
  const sql = postgres(url, { max: 1, prepare: false });

  try {
    const rows = await sql`
      SELECT
        p.id,
        p.slug,
        p.name,
        COALESCE(c.name, '') AS category_name,
        p.age_min,
        p.age_max
      FROM products p
      LEFT JOIN categories c ON c.id = p.category_id AND c.deleted_at IS NULL
      WHERE p.deleted_at IS NULL
        AND p.is_active = true
      ORDER BY c.name NULLS LAST, p.name
    `;

    const header = ['id', 'slug', 'name', 'category', 'age_min_db', 'age_max_db',
      'age_min_months', 'age_max_months', 'notes'];

    const csvLines = [header.join(',')];
    for (const row of rows) {
      csvLines.push([
        escapeCsv(row.id),
        escapeCsv(row.slug.trim()),
        escapeCsv(row.name),
        escapeCsv(row.category_name),
        escapeCsv(row.age_min),   // empty string when NULL
        escapeCsv(row.age_max),   // empty string when NULL
        '',                        // age_min_months — team fills this in
        '',                        // age_max_months — team fills this in
        '',                        // notes          — team fills this in
      ].join(','));
    }

    const outputPath = resolve(__dirname, '../../age-data-audit.csv');
    writeFileSync(outputPath, csvLines.join('\n'), 'utf-8');

    const nullCount = rows.filter((r) => r.age_min == null && r.age_max == null).length;
    const partialCount = rows.filter((r) =>
      (r.age_min == null) !== (r.age_max == null),
    ).length;
    const completeCount = rows.filter((r) => r.age_min != null && r.age_max != null).length;

    console.log(`Total active products: ${rows.length}`);
    console.log(`  age_min AND age_max both NULL : ${nullCount}  ← needs population`);
    console.log(`  One of min/max NULL (partial) : ${partialCount}  ← needs review`);
    console.log(`  Both age_min AND age_max set  : ${completeCount}  ← already done`);
    console.log('');
    console.log(`CSV written to: ${outputPath}`);
    console.log('');
    console.log('Next steps:');
    console.log('  1. Open age-data-audit.csv in a spreadsheet editor');
    console.log('  2. Fill in age_min_months and age_max_months from product packaging');
    console.log('  3. Do NOT guess — leave blank if unsure');
    console.log('  4. Use the Admin UI (Products → Edit → Details) to enter values per product');
    console.log('     OR wait for the batch-import script once the CSV is complete');
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
