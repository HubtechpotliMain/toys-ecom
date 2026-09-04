import { describe, expect, it, vi } from 'vitest';
import { RedisThrottlerStorage } from '../src/common/guards/redis-throttler-storage';
import type { RedisService } from '../src/redis/redis.module';

/**
 * Rate limiting has to be counted centrally to mean anything.
 *
 * With the default in-process storage, `THROTTLE_LIMIT` was the limit *per
 * replica*: three API instances let three times the traffic through, and the
 * effective ceiling moved every time the service scaled. That is backwards for
 * a control whose job is to hold under load — the more instances brought up to
 * survive a burst, the weaker it became.
 *
 * The second property here matters just as much as the first: it must fail
 * open. A limiter that returns 429 because its own store is unreachable turns a
 * Redis incident into a site outage.
 */

function storageWith(
  incrWithTtl: (key: string, ttl: number) => Promise<{ count: number; ttlSeconds: number }>,
) {
  return new RedisThrottlerStorage({ incrWithTtl } as unknown as RedisService);
}

describe('RedisThrottlerStorage', () => {
  it('counts in Redis so every replica shares one budget', async () => {
    // Two instances, one counter: the second request sees the first one's hit.
    let counter = 0;
    const shared = async () => ({ count: ++counter, ttlSeconds: 60 });

    const instanceA = storageWith(shared);
    const instanceB = storageWith(shared);

    const first = await instanceA.increment('ip:1.2.3.4', 60_000, 2, 0, 'default');
    const second = await instanceB.increment('ip:1.2.3.4', 60_000, 2, 0, 'default');
    const third = await instanceA.increment('ip:1.2.3.4', 60_000, 2, 0, 'default');

    expect(first.totalHits).toBe(1);
    expect(second.totalHits).toBe(2);
    expect(third.totalHits).toBe(3);
    expect(third.isBlocked).toBe(true);
  });

  it('allows requests up to the limit and blocks past it', async () => {
    const storage = storageWith(async () => ({ count: 5, ttlSeconds: 30 }));
    expect((await storage.increment('k', 60_000, 5, 0, 'default')).isBlocked).toBe(false);

    const over = storageWith(async () => ({ count: 6, ttlSeconds: 30 }));
    expect((await over.increment('k', 60_000, 5, 0, 'default')).isBlocked).toBe(true);
  });

  it('reports the real remaining window, not the full one', async () => {
    // Retry-After comes from this. Returning the configured TTL every time
    // would tell a caller 40s into a 60s window to wait another full minute.
    const storage = storageWith(async () => ({ count: 9, ttlSeconds: 17 }));
    const record = await storage.increment('k', 60_000, 5, 0, 'default');
    expect(record.timeToExpire).toBe(17);
    expect(record.timeToBlockExpire).toBe(17);
  });

  it('honours an explicit block duration over the window', async () => {
    const storage = storageWith(async () => ({ count: 9, ttlSeconds: 17 }));
    const record = await storage.increment('k', 60_000, 5, 300_000, 'default');
    expect(record.timeToBlockExpire).toBe(300);
  });

  it('namespaces the key by throttler so two limits do not share a counter', async () => {
    const seen: string[] = [];
    const storage = storageWith(async (key) => {
      seen.push(key);
      return { count: 1, ttlSeconds: 60 };
    });

    await storage.increment('ip:1.2.3.4', 60_000, 5, 0, 'default');
    await storage.increment('ip:1.2.3.4', 60_000, 5, 0, 'login');

    expect(seen).toEqual(['throttle:default:ip:1.2.3.4', 'throttle:login:ip:1.2.3.4']);
  });

  it('lets the request through when the counter is unreachable', async () => {
    // Never turn a storage failure into a 429.
    const storage = storageWith(async () => {
      throw new Error('Redis MULTI returned no result');
    });

    const record = await storage.increment('k', 60_000, 5, 0, 'default');
    expect(record.isBlocked).toBe(false);
    expect(record.totalHits).toBe(0);
  });

  it('converts the window to whole seconds, never zero', async () => {
    // A sub-second TTL must not floor to 0 and expire the key immediately.
    const seen: number[] = [];
    const storage = storageWith(async (_key, ttl) => {
      seen.push(ttl);
      return { count: 1, ttlSeconds: 1 };
    });

    await storage.increment('k', 400, 5, 0, 'default');
    expect(seen[0]).toBe(1);
  });

  it('makes exactly one call to the store per request', async () => {
    // The hot path of every anonymous GET. Separate INCR/EXPIRE/TTL calls would
    // put three round trips on it and undo the work that got these requests
    // down to a single Redis command.
    const incr = vi.fn(async () => ({ count: 1, ttlSeconds: 60 }));
    await storageWith(incr).increment('k', 60_000, 5, 0, 'default');
    expect(incr).toHaveBeenCalledTimes(1);
  });
});
