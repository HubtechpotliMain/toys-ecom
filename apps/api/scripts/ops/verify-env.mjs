#!/usr/bin/env node
/**
 * Env validation report for Railway / local.
 * Usage: node apps/api/scripts/ops/verify-env.mjs
 */
const requiredCritical = ['DATABASE_URL', 'JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET'];
const recommended = [
  'REDIS_URL',
  'CORS_ORIGINS',
  'API_URL',
  'MEILISEARCH_HOST',
  'MEILISEARCH_API_KEY',
  'SEARCH_ENABLED',
  'QUEUE_ENABLED',
  'QUEUE_MODE',
  'SENTRY_DSN',
];

const missingCritical = requiredCritical.filter((k) => !process.env[k] || String(process.env[k]).length < 8);
const missingRecommended = recommended.filter((k) => process.env[k] === undefined || process.env[k] === '');

const meiliHost = process.env.MEILISEARCH_HOST || process.env.MEILI_HOST || '';
const warnings = [];
if (/localhost|127\.0\.0\.1/i.test(meiliHost) && process.env.NODE_ENV === 'production') {
  warnings.push('MEILISEARCH_HOST points at localhost in production — search will be disabled');
}
if (!meiliHost && process.env.SEARCH_ENABLED === 'true') {
  warnings.push('SEARCH_ENABLED=true but MEILISEARCH_HOST is empty');
}

const report = {
  ok: missingCritical.length === 0,
  missingCritical,
  missingRecommended,
  warnings,
  productionDefaults: {
    QUEUE_MODE: process.env.QUEUE_MODE || 'critical (default)',
    SEARCH_ENABLED: process.env.SEARCH_ENABLED ?? 'auto',
    QUEUE_ENABLED: process.env.QUEUE_ENABLED ?? 'true',
  },
};

console.log(JSON.stringify(report, null, 2));
process.exit(report.ok ? 0 : 1);
