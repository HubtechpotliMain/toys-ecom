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
await hit('health_ready', `${apiBase}/health/ready`);

// Production gate: database must be healthy; Redis may be degraded (fail-open).
try {
  const healthRes = await fetch(`${apiBase}/health/ready`, { signal: AbortSignal.timeout(10_000) });
  const healthJson = await healthRes.json().catch(() => null);
  const payload = healthJson?.data ?? healthJson;
  const db = payload?.database ?? payload?.services?.database;
  const overall = payload?.status;
  const dbOk = db === 'healthy' || db === 'ok';
  const overallOk = overall === 'healthy' || overall === 'degraded' || overall === 'ok';
  checks.push({
    name: 'database_healthy',
    ok: dbOk && overallOk && overall !== 'offline',
    database: db,
    status: overall,
    redisCircuit: payload?.services?.redisCircuit,
    redisMemoryFallback: payload?.services?.redisMemoryFallback,
  });
} catch (err) {
  checks.push({ name: 'database_healthy', ok: false, error: String(err?.message ?? err) });
}

if (webUrl) await hit('web', webUrl.replace(/\/$/, '') + '/');

// Warm common API paths
for (const path of ['/catalog/products?limit=1', '/search?q=toy&limit=1']) {
  await hit(`warm${path}`, `${apiBase}${path}`);
}

const healthOk = checks
  .filter((c) => c.name === 'ops_health' || c.name === 'health' || c.name === 'health_ready')
  .some((c) => c.ok);
const dbOk = checks.find((c) => c.name === 'database_healthy')?.ok ?? false;
const ok = healthOk && dbOk;
console.log(JSON.stringify({ ok, checks }, null, 2));
process.exit(ok ? 0 : 1);
