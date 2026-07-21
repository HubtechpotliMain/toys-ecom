#!/usr/bin/env node
/**
 * Cache warm + post-deploy verification.
 * Usage: API_URL=https://api.example.com/v1 WEB_URL=https://… node apps/api/scripts/ops/deploy-verify.mjs
 */
const apiBase = (process.env.API_URL || process.env.OPS_API_URL || 'http://localhost:3001/v1').replace(
  /\/$/,
  '',
);
const webUrl = process.env.WEB_URL;

const checks = [];

async function hit(name, url) {
  const t0 = Date.now();
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    checks.push({ name, ok: res.ok, status: res.status, ms: Date.now() - t0 });
  } catch (err) {
    checks.push({ name, ok: false, error: String(err?.message ?? err), ms: Date.now() - t0 });
  }
}

await hit('ops_health', `${apiBase}/ops/health`);
await hit('health', `${apiBase}/health`);
if (webUrl) await hit('web', webUrl.replace(/\/$/, '') + '/');

// Warm common API paths
for (const path of ['/catalog/products?limit=1', '/search?q=toy&limit=1']) {
  await hit(`warm${path}`, `${apiBase}${path}`);
}

const ok = checks.filter((c) => c.name === 'ops_health' || c.name === 'health').some((c) => c.ok);
console.log(JSON.stringify({ ok, checks }, null, 2));
process.exit(ok ? 0 : 1);
