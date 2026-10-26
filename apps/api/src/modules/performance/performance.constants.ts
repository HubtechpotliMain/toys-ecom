/** Document 017 — Enterprise Performance Engineering Platform */

export const PERF_REDIS_PREFIX = 'perf:';

export const PERF_METRIC_TYPES = [
  'api_latency',
  'db_latency',
  'search_latency',
  'autocomplete_latency',
  'ai_latency',
  'cache_hit_rate',
  'queue_size',
  'worker_utilization',
  'lcp',
  'fcp',
  'cls',
  'inp',
  'ttfb',
  'checkout_latency',
] as const;

export type PerfMetricType = (typeof PERF_METRIC_TYPES)[number];

/** Cache namespaces — maps to Redis key prefixes used across modules */
export const CACHE_NAMESPACES = {
  product: { prefix: 'catalog:', label: 'Product Cache', ttl: 3600 },
  category: { prefix: 'category:', label: 'Category Cache', ttl: 3600 },
  search: { prefix: 'search:', label: 'Search Cache', ttl: 300 },
  seo: { prefix: 'seo:', label: 'SEO Cache', ttl: 3600 },
  cms: { prefix: 'cms:', label: 'CMS Cache', ttl: 600 },
  recommendation: { prefix: 'rec:', label: 'Recommendation Cache', ttl: 600 },
  analytics: { prefix: 'analytics:', label: 'Analytics Cache', ttl: 300 },
  cx: { prefix: 'cx:', label: 'CX Cache', ttl: 300 },
  ai: { prefix: 'ai:resp:', label: 'AI Response Cache', ttl: 600 },
  response: { prefix: 'http:cache:', label: 'Response Cache', ttl: 60 },
  query: { prefix: 'query:', label: 'Query Cache', ttl: 300 },
  marketing: { prefix: 'marketing:', label: 'Marketing Cache', ttl: 600 },
} as const;

export type CacheNamespace = keyof typeof CACHE_NAMESPACES;

export const DEFAULT_PERFORMANCE_BUDGETS = {
  homepage_lcp_ms: 2000,
  product_page_lcp_ms: 2000,
  search_latency_ms: 100,
  api_latency_ms: 200,
  checkout_latency_ms: 500,
} as const;

export const BENCHMARK_TYPES = [
  'api_health',
  'search_stress',
  'cache_warm',
  'queue_drain',
  'db_ping',
] as const;

export type BenchmarkType = (typeof BENCHMARK_TYPES)[number];

export const SLOW_QUERY_THRESHOLD_MS = 200;

export const PERF_SNAPSHOT_INTERVAL_MS = 5 * 60 * 1000;

export function percentile(values: number[], p: number): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, idx)] ?? 0;
}

export function avg(values: number[]): number {
  if (!values.length) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}
