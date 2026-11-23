#!/usr/bin/env node
/**
 * Claude content-pack comparison (IMPLEMENTATION_PLAN B6).
 *
 * Runs the content pack for a fixed list of products on each model, writes
 * NOTHING to the products or the review queue (writeDrafts: false), and saves a
 * blind CSV for staff to rate plus a cost/flag summary.
 *
 *   API_URL=https://api.example.com ADMIN_API_TOKEN=... \
 *     node apps/api/scripts/ai-eval/run-content-eval.mjs eval-set.json [--dry-run]
 *
 * eval-set.json: { "productIds": ["uuid", ...] }  (aim for 20: 8 well documented,
 * 8 sparse, 4 with unusual images)
 *
 * --dry-run prints the cost estimate from the API and sends nothing to Claude.
 * Every real run spends credit (roughly $0.05-0.10 per product per model at list
 * price), so run it once and again only after a prompt change.
 *
 * Output: eval-out/<date>/blind.csv (model names replaced by letters),
 *         eval-out/<date>/key.json (which letter is which model; keep it from raters),
 *         eval-out/<date>/summary.md
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomInt } from 'node:crypto';

const MODELS = (process.env.EVAL_MODELS || 'claude-opus-5-5,claude-sonnet-5-5').split(',').map((s) => s.trim());
const api = (process.env.API_URL || '').replace(/\/$/, '');
const token = process.env.ADMIN_API_TOKEN;
const [setPath, ...flags] = process.argv.slice(2);
const dryRun = flags.includes('--dry-run');

if (!api || !token || !setPath) {
  console.error('Usage: API_URL=... ADMIN_API_TOKEN=... node run-content-eval.mjs eval-set.json [--dry-run]');
  process.exit(1);
}
const { productIds } = JSON.parse(readFileSync(setPath, 'utf8'));
if (!Array.isArray(productIds) || !productIds.length) {
  console.error('eval set must contain a non-empty "productIds" array');
  process.exit(1);
}

async function call(path, body) {
  const res = await fetch(`${api}/v1/admin/ai/claude${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${res.status} ${text.slice(0, 300)}`);
  const json = JSON.parse(text);
  // The API wraps every response as { success, data, error }.
  return json && typeof json === 'object' && 'success' in json ? json.data : json;
}

const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

if (dryRun) {
  for (const model of MODELS) {
    const plan = await call('/batches/plan', { productIds, model });
    // The eval runs synchronously (list price), which is twice the batch estimate.
    console.log(`${model}: ${plan.products} products, about $${(plan.perProductUsd * 2 * plan.products).toFixed(2)}`);
  }
  const budget = await call('/budget');
  console.log(`Budget left under the cap: $${budget.remainingUsd}`);
  process.exit(0);
}

// Shuffle the letter assignment so raters cannot learn which letter is which.
const letters = MODELS.map((_, i) => String.fromCharCode(65 + i));
for (let i = letters.length - 1; i > 0; i--) {
  const j = randomInt(i + 1);
  [letters[i], letters[j]] = [letters[j], letters[i]];
}
const letterOf = Object.fromEntries(MODELS.map((m, i) => [m, letters[i]]));

const rows = [];
const stats = Object.fromEntries(MODELS.map((m) => [m, { cost: 0, ok: 0, failed: 0, flags: 0, ms: [] }]));
for (const productId of productIds) {
  for (const model of MODELS) {
    const started = Date.now();
    try {
      const r = await call('/content-pack', { productId, model, writeDrafts: false });
      const s = stats[model];
      s.ok += 1;
      s.cost += r.costUsd;
      s.ms.push(Date.now() - started);
      s.flags += Object.values(r.issues).reduce((n, list) => n + list.length, 0);
      rows.push({
        productId,
        version: letterOf[model],
        seo_title: r.pack.seo_title,
        meta_description: r.pack.meta_description,
        short_description: r.pack.short_description,
        description: r.pack.description,
        key_features: r.pack.key_features.map((f) => `${f.title}: ${f.description}`).join(' | '),
        faqs: r.pack.faqs.map((f) => `Q: ${f.question} A: ${f.answer}`).join(' | '),
        missing_facts: r.pack.missing_facts.join(', '),
        fact_flags: Object.entries(r.issues)
          .map(([k, v]) => `${k}: ${v.map((i) => i.message).join('; ')}`)
          .join(' | '),
      });
      console.log(`${productId} ${model}: $${r.costUsd.toFixed(4)}`);
    } catch (err) {
      stats[model].failed += 1;
      console.error(`${productId} ${model}: FAILED ${err.message}`);
    }
  }
}

const day = new Date().toISOString().slice(0, 10);
const out = join(process.cwd(), 'eval-out', day);
mkdirSync(out, { recursive: true });
const cols = [
  'productId', 'version', 'seo_title', 'meta_description', 'short_description', 'description',
  'key_features', 'faqs', 'missing_facts', 'fact_flags', 'rating_1_to_5', 'factual_error_yes_no', 'notes',
];
rows.sort((a, b) => a.productId.localeCompare(b.productId) || a.version.localeCompare(b.version));
writeFileSync(join(out, 'blind.csv'), [cols.join(','), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(','))].join('\n'));
writeFileSync(join(out, 'key.json'), JSON.stringify(letterOf, null, 2));

const pct = (arr, q) => (arr.length ? [...arr].sort((a, b) => a - b)[Math.min(arr.length - 1, Math.floor(q * arr.length))] : 0);
const summary = [
  `# Content pack eval ${day}`,
  '',
  `${productIds.length} products. Nothing was written to products or drafts.`,
  '',
  '| Model | OK | Failed | Total cost | Cost per product | Fact-check flags | p50 s | p95 s |',
  '|---|---|---|---|---|---|---|---|',
  ...MODELS.map((m) => {
    const s = stats[m];
    return `| ${m} | ${s.ok} | ${s.failed} | $${s.cost.toFixed(3)} | $${(s.cost / Math.max(1, s.ok)).toFixed(4)} | ${s.flags} | ${(pct(s.ms, 0.5) / 1000).toFixed(1)} | ${(pct(s.ms, 0.95) / 1000).toFixed(1)} |`;
  }),
  '',
  'Decision rule (CLAUDE_API_ARCHITECTURE section 4.3): the cheapest model within 0.3 of the best average human rating wins; any model with a factual-error rate above 2% is out.',
  'Give blind.csv to two staff; do not share key.json until the ratings are in.',
].join('\n');
writeFileSync(join(out, 'summary.md'), summary);
console.log(`\n${summary}\n\nWritten to ${out}`);
