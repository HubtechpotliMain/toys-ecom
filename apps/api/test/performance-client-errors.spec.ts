import { describe, expect, it, vi } from 'vitest';
import { PerformanceService } from '../src/modules/performance/performance.service';

/**
 * Browser error reports: the same failure on different products/orders must
 * collapse into one fingerprint, persistence failures must not surface to the
 * reporting client, and the in-process tracker must see every report.
 */
function build(opts: { persistFails?: boolean } = {}) {
  const repo = {
    insertClientError: vi.fn(async () => {
      if (opts.persistFails) throw new Error('db down');
      return [{ id: 'e1' }];
    }),
    listClientErrorGroups: vi.fn(async () => []),
  };
  const errors = { track: vi.fn() };
  const logger = { warn: vi.fn() };
  const none = {} as never;
  const svc = new PerformanceService(
    none, none, none, none, none, none, none,
    logger as never, none, errors as never, none, none, repo as never,
  );
  return { svc, repo, errors, logger };
}

describe('PerformanceService.recordClientError', () => {
  it('fingerprints the same message with different ids identically', async () => {
    const { svc } = build();
    const a = await svc.recordClientError({ message: 'Minified React error #418; product 8f3a9c1d2e', source: 'window.error', path: '/products/a' });
    const b = await svc.recordClientError({ message: 'Minified React error #418; product 11aa22bb33', source: 'window.error', path: '/products/b' });
    const c = await svc.recordClientError({ message: 'Minified React error #418; product 11aa22bb33', source: 'unhandledrejection' });
    expect(a.fingerprint).toBe(b.fingerprint);
    expect(a.fingerprint).not.toBe(c.fingerprint);
    expect(a.fingerprint).toHaveLength(64);
  });

  it('persists with the fingerprint and mirrors into the live tracker', async () => {
    const { svc, repo, errors } = build();
    await svc.recordClientError({ message: 'boom', source: 'route-boundary', path: '/cart', userAgent: 'ua' });
    expect(repo.insertClientError).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'boom', source: 'route-boundary', path: '/cart', userAgent: 'ua', fingerprint: expect.any(String) }),
    );
    expect(errors.track).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'client:route-boundary', message: 'boom', path: '/cart', method: 'BROWSER' }),
    );
  });

  it('never throws to the reporting client when persistence fails', async () => {
    const { svc, logger } = build({ persistFails: true });
    await expect(svc.recordClientError({ message: 'x', source: 'window' })).resolves.toEqual({ fingerprint: expect.any(String) });
    expect(logger.warn).toHaveBeenCalledTimes(1);
  });

  it('lists groups since the requested window', async () => {
    const { svc, repo } = build();
    const before = Date.now();
    await svc.listClientErrors(2, 10);
    const [since, limit] = repo.listClientErrorGroups.mock.calls[0] as unknown as [Date, number];
    expect(limit).toBe(10);
    expect(before - since.getTime()).toBeGreaterThanOrEqual(2 * 3600 * 1000 - 50);
  });
});
