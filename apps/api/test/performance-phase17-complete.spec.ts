import { describe, expect, it } from 'vitest';
import { QUEUE_NAMES } from '../src/common/constants';
import { BACKGROUND_JOB_DOMAINS } from '../src/modules/performance/engines/background-jobs-registry.service';
import { DEFAULT_PERFORMANCE_BUDGETS } from '../src/modules/performance/performance.constants';

describe('Phase 17.4 — Background processing', () => {
  it('registers SEO queue alongside AI/Email/Search/Analytics', () => {
    expect(QUEUE_NAMES.SEO).toBe('seo');
    expect(QUEUE_NAMES.AI).toBe('ai');
    expect(QUEUE_NAMES.EMAIL).toBe('email');
    expect(QUEUE_NAMES.SEARCH_SYNC).toBe('search-sync');
    expect(QUEUE_NAMES.ANALYTICS).toBe('analytics');
  });

  it('catalogs enterprise job domains', () => {
    const domains = BACKGROUND_JOB_DOMAINS.map((d) => d.domain);
    expect(domains).toEqual(expect.arrayContaining(['email', 'ai', 'search', 'seo', 'analytics']));
    for (const d of BACKGROUND_JOB_DOMAINS) {
      expect(d.blockingUserRequest).toBe(false);
    }
  });

  it('loads SEO jobs service', async () => {
    const mod = await import('../src/modules/seo/engines/seo-jobs.service');
    expect(mod.SeoJobsService).toBeDefined();
  });
});

describe('Phase 17.5 — Observability', () => {
  it('loads structured logger, traces, error tracker', async () => {
    const logger = await import('../src/modules/performance/engines/structured-logger.service');
    const traces = await import('../src/modules/performance/engines/trace-engine.service');
    const errors = await import('../src/modules/performance/engines/error-tracker.service');
    expect(logger.StructuredLoggerService).toBeDefined();
    expect(traces.TraceEngineService).toBeDefined();
    expect(errors.ErrorTrackerService).toBeDefined();
  });

  it('tracks errors in ring buffer', async () => {
    const { ErrorTrackerService } = await import('../src/modules/performance/engines/error-tracker.service');
    const tracker = new ErrorTrackerService();
    tracker.track({ status: 500, code: 'INTERNAL', message: 'boom', path: '/v1/test' });
    const summary = tracker.summary();
    expect(summary.totalTracked).toBe(1);
    expect(summary.last5xxInBuffer).toBe(1);
  });
});

describe('Phase 17.6 — Capacity & load', () => {
  it('keeps enterprise budgets', () => {
    expect(DEFAULT_PERFORMANCE_BUDGETS.search_latency_ms).toBeLessThanOrEqual(100);
    expect(DEFAULT_PERFORMANCE_BUDGETS.api_latency_ms).toBeLessThanOrEqual(200);
  });

  it('loads capacity and load-test engines', async () => {
    const capacity = await import('../src/modules/performance/engines/capacity-engine.service');
    const load = await import('../src/modules/performance/engines/load-test-engine.service');
    expect(capacity.CapacityEngineService).toBeDefined();
    expect(load.LoadTestEngineService).toBeDefined();
  });
});
