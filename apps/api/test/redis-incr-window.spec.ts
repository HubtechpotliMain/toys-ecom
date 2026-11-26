import { describe, expect, it } from 'vitest';
import { RedisService } from '../src/redis/redis.module';

/**
 * The rate limiter's counter must live in a FIXED window.
 *
 * incrWithTtl used to run EXPIRE on every hit, restarting the 60 s window on
 * every request: the counter only reset after a full minute with no traffic.
 * The storefront's shared bucket passed 300 during a busy minute and then
 * stayed at 429 while shoppers kept arriving — product pages showed "Something
 * went wrong" (26 Nov 2026).
 *
 * The fake below implements the Redis semantics that matter (SET NX EX, INCR
 * keeping an expiry, EXPIRE, TTL) against a controllable clock.
 */
class FakeRedis {
  now = 0;
  private store = new Map<string, { value: number; expiresAt: number | null }>();

  private live(key: string) {
    const e = this.store.get(key);
    if (e && e.expiresAt !== null && e.expiresAt <= this.now) this.store.delete(key);
    return this.store.get(key);
  }

  put(key: string, value: number, expiresAt: number | null) {
    this.store.set(key, { value, expiresAt });
  }

  async expire(key: string, ttl: number) {
    const e = this.live(key);
    if (e) e.expiresAt = this.now + ttl * 1000;
    return e ? 1 : 0;
  }

  multi() {
    const ops: Array<() => unknown> = [];
    const chain = {
      set: (key: string, value: string, _ex: 'EX', ttl: number, nx: 'NX') => {
        ops.push(() => {
          if (nx === 'NX' && this.live(key)) return null;
          this.store.set(key, { value: Number(value), expiresAt: this.now + ttl * 1000 });
          return 'OK';
        });
        return chain;
      },
      incr: (key: string) => {
        ops.push(() => {
          const e = this.live(key);
          if (!e) {
            this.store.set(key, { value: 1, expiresAt: null });
            return 1;
          }
          e.value += 1;
          return e.value;
        });
        return chain;
      },
      expire: (key: string, ttl: number) => {
        ops.push(() => {
          const e = this.live(key);
          if (e) e.expiresAt = this.now + ttl * 1000;
          return e ? 1 : 0;
        });
        return chain;
      },
      ttl: (key: string) => {
        ops.push(() => {
          const e = this.live(key);
          if (!e) return -2;
          if (e.expiresAt === null) return -1;
          return Math.ceil((e.expiresAt - this.now) / 1000);
        });
        return chain;
      },
      exec: async () => ops.map((op) => [null, op()]),
    };
    return chain;
  }
}

function service(fake: FakeRedis) {
  return new RedisService(fake as never, {} as never);
}

describe('RedisService.incrWithTtl window', () => {
  it('starts a window on the first hit and counts within it', async () => {
    const fake = new FakeRedis();
    const redis = service(fake);
    expect(await redis.incrWithTtl('k', 60)).toEqual({ count: 1, ttlSeconds: 60 });
    fake.now = 10_000;
    expect(await redis.incrWithTtl('k', 60)).toEqual({ count: 2, ttlSeconds: 50 });
  });

  it('resets on schedule even when traffic never stops', async () => {
    const fake = new FakeRedis();
    const redis = service(fake);
    // One request a second for 61 seconds: the old sliding EXPIRE never let
    // this counter reach zero; a fixed window must restart at 60 s.
    let last = { count: 0, ttlSeconds: 0 };
    for (let s = 0; s <= 60; s++) {
      fake.now = s * 1000;
      last = await redis.incrWithTtl('k', 60);
    }
    expect(last.count).toBe(1);
    expect(last.ttlSeconds).toBe(60);
  });

  it('gives a counter left without an expiry one, so it cannot block forever', async () => {
    const fake = new FakeRedis();
    fake.put('k', 900, null);
    const redis = service(fake);
    expect((await redis.incrWithTtl('k', 60)).count).toBe(901);
    fake.now = 61_000;
    expect((await redis.incrWithTtl('k', 60)).count).toBe(1);
  });
});
