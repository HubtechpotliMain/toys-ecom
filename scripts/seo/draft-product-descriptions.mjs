#!/usr/bin/env node
/**
 * Drafts structured product descriptions from REAL catalogue attributes only,
 * into a CSV for human review. It never writes to the database or the API.
 *
 *   node scripts/seo/draft-product-descriptions.mjs [--limit 20] [--out seo/samples/product-description-drafts.csv]
 *                                                   [--api https://api.khilonajunction.com/v1]
 *
 * Picks the products with the SHORTEST current descriptions (the thin ones),
 * reads each product's public detail record, and assembles these sections
 * from stored data only:
 *   Key features · Age suitability · Material & safety · Dimensions ·
 *   Battery · What's in the box · Care · Delivery & returns
 * A section with no stored fact is left out and named in `missing_facts`;
 * nothing is inferred from the product name or invented. BIS/ISI is
 * mentioned only when `compliance.bisNumber` is set. Ages are stored in
 * MONTHS; an age that contradicts the product name ("toddler", "baby") is
 * reported in `warnings` instead of being repeated.
 *
 * Reads are gentle: one request at a time with a pause between them.
 * Product views are counted by the browser beacon, not by these API reads.
 * Node 22, no dependencies.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
const API = opt('api', 'https://api.khilonajunction.com/v1').replace(/\/$/, '');
const LIMIT = Number(opt('limit', 20));
const OUT = opt('out', 'seo/samples/product-description-drafts.csv');
const PAUSE_MS = 400;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'khilona-seo-drafts/1.0' } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

/** Every published product in the list endpoint (max 100 per page). */
async function listAll() {
  const out = [];
  for (let page = 1; page <= 30; page++) {
    const j = await getJson(`${API}/products?limit=100&page=${page}`);
    const rows = Array.isArray(j.data) ? j.data : [];
    out.push(...rows);
    if (rows.length < 100) break;
    await sleep(PAUSE_MS);
  }
  return out;
}

const stripHtml = (s) => String(s ?? '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

function section(product, key) {
  const row = (product.content ?? []).find((c) => c.section === key);
  return (row?.items ?? []).filter((i) => typeof i === 'string' && i.trim());
}

function spec(product, re) {
  const row = (product.specifications ?? []).find((s) => re.test(s.key ?? ''));
  return row?.value ? String(row.value).trim() : null;
}

function ageText(minM, maxM) {
  if (minM == null && maxM == null) return null;
  const fmt = (m) => (m < 24 ? `${m} months` : `${Math.floor(m / 12)} years`);
  if (minM != null && (maxM == null || maxM >= 999)) return `${fmt(minM)} and up`;
  if (minM != null && maxM != null) return `${fmt(minM)} to ${fmt(maxM)}`;
  return `up to ${fmt(maxM)}`;
}

function ageWarnings(name, minM, maxM) {
  const n = name.toLowerCase();
  const w = [];
  if (/(toddler|baby|infant|newborn)/.test(n) && minM != null && minM >= 36) {
    w.push(`name says "${/(toddler|baby|infant|newborn)/.exec(n)[1]}" but stored minimum age is ${minM} months`);
  }
  if (minM != null && minM >= 156 && !/(adult|collector|teen|18\+)/.test(n)) {
    w.push(`stored minimum age ${minM} months (${Math.floor(minM / 12)}+ years) looks too high for a toy; check the box`);
  }
  if (minM == null) w.push('no age stored');
  return w;
}

/** "7-Day Return Policy: …" / "returns within 7 days …" → 7, else null. */
function returnDays(text) {
  const m = /(\d{1,2})\s*-?\s*days?/i.exec(stripHtml(text));
  return m ? Number(m[1]) : null;
}

/** Joins stored bullet items into sentences without doubling full stops. */
const sentences = (items) => items.map((i) => (/[.!?]$/.test(i.trim()) ? i.trim() : `${i.trim()}.`)).join(' ');

function draft(p, offers) {
  const g = p.general ?? {};
  const name = stripHtml(g.name);
  const facts = [];
  const missing = [];
  const parts = [];

  const lead = stripHtml(g.shortDescription) || null;
  if (lead) {
    parts.push(lead);
    facts.push('shortDescription');
  }

  const features = section(p, 'key_features').length ? section(p, 'key_features') : section(p, 'why_parents_love');
  if (features.length) {
    parts.push(`Key features:\n${features.slice(0, 6).map((f) => `- ${f}`).join('\n')}`);
    facts.push('content.key_features');
  } else missing.push('key features');

  const age = ageText(g.ageMin, g.ageMax);
  const warnings = ageWarnings(name, g.ageMin, g.ageMax);
  if (age && warnings.length === 0) {
    parts.push(`Age suitability: recommended for ages ${age}.`);
    facts.push('ageMin/ageMax');
  } else missing.push('age (missing or contradicts the product)');

  const material = spec(p, /material/i);
  const bis = p.compliance?.bisNumber;
  const safety = section(p, 'safety');
  const safetyBits = [];
  if (material) safetyBits.push(`Material: ${material}.`);
  if (bis) safetyBits.push(`BIS certification number: ${bis}.`);
  if (safety.length) safetyBits.push(sentences(safety));
  if (safetyBits.length) {
    parts.push(`Material & safety: ${safetyBits.join(' ')}`);
    facts.push('specifications.material / compliance / content.safety');
  } else missing.push('material');
  if (!bis) missing.push('BIS number (not stated; do not claim BIS/ISI)');

  const dims = spec(p, /dimension|size|length|height|width/i);
  if (dims) {
    parts.push(`Dimensions: ${dims}.`);
    facts.push('specifications.dimensions');
  } else missing.push('dimensions');

  const battery = spec(p, /batter|power|charg/i);
  if (battery) {
    parts.push(`Battery: ${battery}.`);
    facts.push('specifications.battery');
  } else missing.push('battery (state "no batteries needed" only if true)');

  const box = section(p, 'box_contents');
  if (box.length) {
    parts.push(`What's in the box: ${box.join(', ')}.`);
    facts.push('content.box_contents');
  } else missing.push("what's in the box");

  const care = section(p, 'care');
  if (care.length) {
    parts.push(`Care: ${sentences(care)}`);
    facts.push('content.care');
  } else missing.push('care instructions');

  const days = p.compliance?.returnPolicy ? returnDays(p.compliance.returnPolicy) : null;
  const threshold = offers?.freeShippingThreshold;
  const delivery = [];
  if (threshold != null) delivery.push(`Free delivery across India on orders above ₹${threshold}.`);
  // Wording of the published policy (/returns): unused, original packaging.
  if (days) delivery.push(`Returns accepted within ${days} days of delivery if unused and in original packaging.`);
  else missing.push('return window');
  if (delivery.length) {
    parts.push(`Delivery & returns: ${delivery.join(' ')}`);
    facts.push('offers.freeShippingThreshold / compliance.returnPolicy');
  }

  if (!g.brand || g.brand.slug === 'generic') warnings.push('brand is "Generic": add the real manufacturer brand if known');
  const variants = p.variants ?? [];
  if (!variants.some((v) => v.barcode || v.mpn)) warnings.push('no GTIN/barcode or MPN on any variant');

  return {
    slug: p.slug,
    name,
    category: g.category?.name ?? '',
    price_inr: p.pricing?.sellingPrice ?? '',
    current_description_chars: stripHtml(g.description).length,
    current_description: stripHtml(g.description),
    draft_description: parts.join('\n\n'),
    facts_used: facts.join('; '),
    missing_facts: missing.join('; '),
    warnings: warnings.join('; '),
  };
}

const csvCell = (v) => {
  const s = String(v ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

async function main() {
  const list = await listAll();
  console.log(`Listed ${list.length} products`);
  // The list has no description, so read details in a stable order and keep
  // the thinnest LIMIT. Reads at most 3×LIMIT details to stay gentle.
  const pool = list.slice().sort((a, b) => a.slug.localeCompare(b.slug)).slice(0, Math.max(LIMIT * 3, LIMIT));
  const details = [];
  for (const row of pool) {
    try {
      const j = await getJson(`${API}/products/${encodeURIComponent(row.slug)}`);
      details.push({ product: j.data.product, offers: j.data.offers });
    } catch (e) {
      console.warn(`skip ${row.slug}: ${e.message}`);
    }
    await sleep(PAUSE_MS);
  }
  const rows = details
    .map((d) => draft(d.product, d.offers))
    .sort((a, b) => a.current_description_chars - b.current_description_chars)
    .slice(0, LIMIT);

  const header = Object.keys(rows[0] ?? { slug: '' });
  const csv = [header.join(','), ...rows.map((r) => header.map((h) => csvCell(r[h])).join(','))].join('\r\n');
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, `﻿${csv}\r\n`, 'utf8');
  console.log(`Wrote ${rows.length} drafts to ${OUT}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
