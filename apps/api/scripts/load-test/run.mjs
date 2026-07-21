#!/usr/bin/env node
/**
 * Phase 17.6 — CLI load test runner (no k6 required)
 *
 * Usage:
 *   node scripts/load-test/run.mjs --scenario mixed_burst --concurrency 50 --iterations 200
 *   API_URL=http://localhost:3001 node scripts/load-test/run.mjs --scenario search_burst
 */

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, cur, i, arr) => {
    if (cur.startsWith('--')) acc.push([cur.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : 'true']);
    return acc;
  }, []),
);

const API_URL = (process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001').replace(/\/v1\/?$/, '');
const scenario = args.scenario || 'mixed_burst';
const concurrency = Number(args.concurrency || 25);
const iterations = Number(args.iterations || 100);

const SCENARIOS = {
  health_burst: [`${API_URL}/v1/health`],
  catalog_burst: [
    `${API_URL}/v1/categories`,
    `${API_URL}/v1/brands`,
    `${API_URL}/v1/products?limit=20`,
  ],
  search_burst: [
    `${API_URL}/v1/search?q=toy&limit=20`,
    `${API_URL}/v1/search?q=lego&limit=20`,
  ],
  mixed_burst: [
    `${API_URL}/v1/health`,
    `${API_URL}/v1/categories`,
    `${API_URL}/v1/products?limit=12`,
    `${API_URL}/v1/search?q=toy&limit=10`,
  ],
};

const budgets = {
  health_burst: 200,
  catalog_burst: 500,
  search_burst: 100,
  mixed_burst: 500,
};

async function main() {
  const urls = SCENARIOS[scenario];
  if (!urls) {
    console.error('Unknown scenario. Use:', Object.keys(SCENARIOS).join(', '));
    process.exit(1);
  }

  console.log(`Load test: ${scenario} concurrency=${concurrency} iterations=${iterations}`);
  console.log(`Target: ${API_URL}`);

  const latencies = [];
  let success = 0;
  let failed = 0;
  let cursor = 0;
  const started = Date.now();

  const workers = Array.from({ length: concurrency }, async () => {
    while (cursor < iterations) {
      const i = cursor++;
      if (i >= iterations) break;
      const url = urls[i % urls.length];
      const t0 = Date.now();
      try {
        const res = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(10000) });
        latencies.push(Date.now() - t0);
        if (res.ok) success++;
        else failed++;
      } catch {
        latencies.push(Date.now() - t0);
        failed++;
      }
    }
  });

  await Promise.all(workers);
  const wall = Date.now() - started;
  latencies.sort((a, b) => a - b);
  const p = (n) => latencies[Math.max(0, Math.ceil((n / 100) * latencies.length) - 1)] || 0;
  const avg = latencies.reduce((a, b) => a + b, 0) / (latencies.length || 1);
  const budget = budgets[scenario];
  const p95 = p(95);

  const report = {
    scenario,
    concurrency,
    iterations,
    success,
    failed,
    avgMs: Math.round(avg * 100) / 100,
    p50Ms: p(50),
    p95Ms: p95,
    p99Ms: p(99),
    rps: Math.round((iterations / Math.max(wall, 1)) * 1000 * 100) / 100,
    budgetMs: budget,
    withinBudget: p95 <= budget && failed === 0,
    wallMs: wall,
  };

  console.log(JSON.stringify(report, null, 2));
  if (!report.withinBudget) {
    console.error('REGRESSION: outside performance budget');
    process.exit(2);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
