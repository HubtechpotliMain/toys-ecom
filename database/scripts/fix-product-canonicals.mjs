#!/usr/bin/env node
/**
 * Clean up bad product.canonical_url values in the catalog.
 *
 * Confirmed by a full live audit of all 77 production products (2026-08-16):
 * 42 had a canonicalUrl that was missing, pointed at a placeholder domain
 * (example.com / example.in), a hostname typo (wwww./ww.khilonajunction.com),
 * or the wrong path (missing /products/, or pointing at a different slug
 * entirely). apps/web/lib/seo-engine.ts's resolveCanonical() already
 * protects the *rendered* pages via a validated fallback — this script
 * cleans the underlying data so it's correct at the source too, and so any
 * other system that reads canonical_url directly (not through the SEO
 * engine) doesn't inherit the same bad values.
 *
 * Safety:
 *   - Re-derives "is this value bad" itself at run time (same rules as
 *     resolveCanonical()) rather than hardcoding a list of rows — safe to
 *     run even if the catalog has changed since the audit.
 *   - Only ever sets canonical_url to the product's OWN correct
 *     `{SITE}/products/{slug}` — never invents a value, never touches a
 *     canonical_url that's already valid.
 *   - Dry run by default; prints exactly what would change. Re-run with
 *     CONFIRM=yes to apply.
 *
 * Usage:
 *   node database/scripts/fix-product-canonicals.mjs
 *   CONFIRM=yes node database/scripts/fix-product-canonicals.mjs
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

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || 'https://khilonajunction.com').replace(/\/$/, '');
const PRODUCTION_HOST = new URL(SITE).hostname.toLowerCase().replace(/^www\./, '');

const PLACEHOLDER_HOSTNAMES = new Set([
  'example.com', 'www.example.com',
  'example.in', 'www.example.in',
  'example.org', 'www.example.org',
  'example.net', 'www.example.net',
  'localhost',
  'test.com', 'www.test.com',
]);

/** Mirrors apps/web/lib/seo-engine.ts's resolveCanonical() validation rules. */
function diagnose(rawCanonicalUrl, slug) {
  const trimmedSlug = slug.trim();
  const expected = `${SITE}/products/${trimmedSlug}`;
  const raw = (rawCanonicalUrl ?? '').trim();

  if (!raw) return { bad: true, reason: 'missing (null/empty)', expected };

  let parsed;
  try {
    parsed = new URL(raw.startsWith('http') ? raw : `${SITE}${raw.startsWith('/') ? raw : `/${raw}`}`);
  } catch {
    return { bad: true, reason: 'malformed URL', expected };
  }

  const host = parsed.hostname.toLowerCase();
  if (PLACEHOLDER_HOSTNAMES.has(host)) {
    return { bad: true, reason: `placeholder domain (${host})`, expected };
  }
  if (host.replace(/^www\./, '') !== PRODUCTION_HOST) {
    return { bad: true, reason: `wrong hostname (${host})`, expected };
  }

  const expectedPath = `/products/${trimmedSlug}`;
  const actualPath = parsed.pathname.length > 1 && parsed.pathname.endsWith('/')
    ? parsed.pathname.slice(0, -1)
    : parsed.pathname;
  if (actualPath !== expectedPath) {
    return { bad: true, reason: `wrong path (${actualPath})`, expected };
  }

  // Also flag (but don't require fixing) a slug with stray whitespace —
  // surfaced for the operator's attention, not auto-corrected here since a
  // slug change needs its own redirect handling, out of scope for this script.
  if (slug !== trimmedSlug) {
    return { bad: false, reason: 'slug has leading/trailing whitespace — needs separate review', expected };
  }

  return { bad: false, reason: null, expected };
}

async function main() {
  const postgres = require('postgres');
  const sql = postgres(url, { max: 1, prepare: false });

  try {
    const products = await sql`
      SELECT id, slug, canonical_url
      FROM products
      WHERE deleted_at IS NULL
      ORDER BY slug
    `;

    const toFix = [];
    const whitespaceSlugs = [];
    for (const p of products) {
      const d = diagnose(p.canonical_url, p.slug);
      if (d.bad) {
        toFix.push({ id: p.id, slug: p.slug, old: p.canonical_url, new: d.expected, reason: d.reason });
      } else if (d.reason) {
        whitespaceSlugs.push({ id: p.id, slug: p.slug });
      }
    }

    const report = {
      totalProducts: products.length,
      flaggedForFix: toFix.length,
      whitespaceSlugsFlaggedOnly: whitespaceSlugs,
      changes: toFix,
    };

    const reportPath = resolve(__dirname, '../../canonical-cleanup-report.json');
    writeFileSync(reportPath, JSON.stringify(report, null, 2));
    console.log(`Report written to ${reportPath}`);
    console.log(JSON.stringify({ totalProducts: report.totalProducts, flaggedForFix: report.flaggedForFix, whitespaceSlugsFlaggedOnly: whitespaceSlugs.length }, null, 2));

    if (toFix.length === 0) {
      console.log('Nothing to fix.');
      return;
    }

    if (process.env.CONFIRM !== 'yes') {
      console.log(`Dry run only — ${toFix.length} products would be updated. Re-run with CONFIRM=yes to apply.`);
      console.log('Sample:', JSON.stringify(toFix.slice(0, 3), null, 2));
      return;
    }

    let updated = 0;
    await sql.begin(async (tx) => {
      for (const change of toFix) {
        // Guarded by the exact old value — if the row changed since the dry
        // run (e.g. someone fixed it manually in the meantime), this is a
        // no-op rather than silently overwriting a newer value.
        const result = await tx`
          UPDATE products
          SET canonical_url = ${change.new}, updated_at = NOW()
          WHERE id = ${change.id}
            AND (canonical_url IS NOT DISTINCT FROM ${change.old})
        `;
        if (result.count > 0) updated++;
      }
    });

    console.log(JSON.stringify({ updated, skipped: toFix.length - updated }, null, 2));
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
