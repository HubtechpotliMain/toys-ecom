import { describe, expect, it } from 'vitest';
import {
  BENCHMARK_TYPES,
  CACHE_NAMESPACES,
  DEFAULT_PERFORMANCE_BUDGETS,
  PERF_METRIC_TYPES,
  avg,
  percentile,
} from '../src/modules/performance/performance.constants';

describe('Performance Foundation (17.1)', () => {
  it('defines cache namespaces for all platform modules', () => {
    expect(CACHE_NAMESPACES.product.prefix).toBe('catalog:');
    expect(CACHE_NAMESPACES.search.prefix).toBe('search:');
    expect(CACHE_NAMESPACES.cms.prefix).toBe('cms:');
    expect(CACHE_NAMESPACES.cx.prefix).toBe('cx:');
    expect(Object.keys(CACHE_NAMESPACES).length).toBeGreaterThanOrEqual(10);
  });

  it('defines enterprise metric types', () => {
    expect(PERF_METRIC_TYPES).toContain('api_latency');
    expect(PERF_METRIC_TYPES).toContain('search_latency');
    expect(PERF_METRIC_TYPES).toContain('cache_hit_rate');
    expect(PERF_METRIC_TYPES).toContain('lcp');
  });

  it('computes latency percentiles', () => {
    const values = [10, 20, 30, 40, 100];
    expect(percentile(values, 50)).toBe(30);
    expect(percentile(values, 95)).toBe(100);
    expect(avg(values)).toBe(40);
  });
});

describe('Performance budgets (17.2–17.3)', () => {
  it('matches enterprise SLA targets', () => {
    expect(DEFAULT_PERFORMANCE_BUDGETS.search_latency_ms).toBeLessThanOrEqual(100);
    expect(DEFAULT_PERFORMANCE_BUDGETS.api_latency_ms).toBeLessThanOrEqual(200);
    expect(DEFAULT_PERFORMANCE_BUDGETS.homepage_lcp_ms).toBeLessThanOrEqual(2000);
    expect(DEFAULT_PERFORMANCE_BUDGETS.checkout_latency_ms).toBeLessThanOrEqual(500);
  });
});

describe('Benchmark & queue platform (17.4–17.6)', () => {
  it('supports benchmark types', () => {
    expect(BENCHMARK_TYPES).toContain('search_stress');
    expect(BENCHMARK_TYPES).toContain('db_ping');
    expect(BENCHMARK_TYPES).toContain('queue_drain');
  });

  it('loads performance engines', async () => {
    const cache = await import('../src/modules/performance/engines/cache-engine.service');
    const queue = await import('../src/modules/performance/engines/queue-engine.service');
    const metrics = await import('../src/modules/performance/engines/metrics-engine.service');
    const health = await import('../src/modules/performance/engines/health-engine.service');
    const benchmark = await import('../src/modules/performance/engines/benchmark-engine.service');
    expect(cache.CacheEngineService).toBeDefined();
    expect(queue.QueueEngineService).toBeDefined();
    expect(metrics.MetricsEngineService).toBeDefined();
    expect(health.HealthEngineService).toBeDefined();
    expect(benchmark.BenchmarkEngineService).toBeDefined();
  }, 15000);

  it('registers PERFORMANCE queue name', async () => {
    const { QUEUE_NAMES } = await import('../src/common/constants');
    expect(QUEUE_NAMES.PERFORMANCE).toBe('performance');
  });
});
