import { Global, Inject, Injectable, Logger, Module, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';
import { AppConfigService } from '../config/config.service';
import { REDIS_CLIENT } from '../common/constants';
import { InMemoryStore } from './in-memory-store';
import { RedisCircuitBreaker } from './redis-circuit-breaker';

export type RedisBackend = Redis | InMemoryStore;

/** How often a process stuck on the in-memory fallback retries the real Redis. */
const RECOVERY_PROBE_MS = 30_000;

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  readonly circuit = new RedisCircuitBreaker();
  /** In-process fallback used when circuit is OPEN or Redis ops fail. */
  private readonly memory = new InMemoryStore();

  private backend: RedisBackend;
  private recoveryTimer: ReturnType<typeof setInterval> | null = null;
  private recovering = false;
  private readonly recoveryListeners: Array<() => void | Promise<void>> = [];

  constructor(
    @Inject(REDIS_CLIENT) backend: RedisBackend,
    private readonly config: AppConfigService,
  ) {
    this.backend = backend;
    if (this.usingMemoryFallback) this.startRecoveryProbe();
  }

  /**
   * True while this process is serving from a per-process Map instead of Redis.
   *
   * This used to be a readonly field decided once, in a factory that ran a
   * single time at boot — so a Redis that was merely slow to start, or briefly
   * unreachable during a deploy, permanently disabled caching, rate limiting
   * and every background queue for the life of the process. Nothing recovered
   * it, and nothing restarted the container either: the Railway healthcheck
   * hits `/v1/health/live`, which stays green throughout. It is now a live
   * reading, re-probed on a timer.
   */
  get usingMemoryFallback(): boolean {
    return this.backend instanceof InMemoryStore;
  }

  /** Run when this process reconnects to real Redis after a fallback. */
  onRecovered(listener: () => void | Promise<void>) {
    this.recoveryListeners.push(listener);
  }

  private startRecoveryProbe() {
    if (this.recoveryTimer) return;
    this.recoveryTimer = setInterval(() => {
      void this.tryRecover();
    }, RECOVERY_PROBE_MS);
    // Never hold the event loop open for a retry.
    this.recoveryTimer.unref?.();
  }

  private async tryRecover() {
    if (this.recovering || !this.usingMemoryFallback) return;
    this.recovering = true;
    try {
      // Same probe the boot path uses, for the same reason: a quota-exhausted
      // backend answers PING and fails every real command.
      const client = await probeRedis(this.config.redisUrl);
      if (!client) return;

      this.backend = client;
      this.circuit.reset();
      if (this.recoveryTimer) {
        clearInterval(this.recoveryTimer);
        this.recoveryTimer = null;
      }
      this.logger.log('Redis reachable again — switched off the in-memory fallback.');

      // Keys written while degraded lived in this process only and were never
      // shared, so they are not migrated: cache entries simply re-populate, and
      // per-process rate-limit counters would be wrong to carry over anyway.
      for (const listener of this.recoveryListeners) {
        try {
          await listener();
        } catch (err) {
          this.logger.error(
            `Redis recovery listener failed: ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }
    } finally {
      this.recovering = false;
    }
  }

  get client(): RedisBackend {
    return this.backend;
  }

  get circuitState() {
    return this.circuit.getStatus();
  }

  get quotaExceeded() {
    return this.circuit.getQuotaExceeded();
  }

  /** True when queues/cache should treat Redis as unavailable. */
  get isDegraded(): boolean {
    return this.usingMemoryFallback || this.circuit.isOpen() || this.quotaExceeded;
  }

  private logOpenOnce() {
    if (this.circuit.consumeOpenLog()) {
      this.logger.warn('Redis circuit OPEN — skipping Redis for 60s');
    }
  }

  private async runRedis<T>(
    op: string,
    fn: () => Promise<T>,
    fallback: () => Promise<T> | T,
  ): Promise<T> {
    if (this.usingMemoryFallback) {
      return fallback();
    }

    if (this.circuit.isOpen()) {
      this.logOpenOnce();
      return fallback();
    }

    if (!this.circuit.tryAcquireHalfOpenProbe()) {
      return fallback();
    }

    try {
      const result = await fn();
      this.circuit.recordSuccess(op);
      return result;
    } catch (err) {
      this.circuit.recordFailure(err);
      this.logOpenOnce();
      this.logger.warn(
        `Redis ${op} failed: ${err instanceof Error ? err.message : String(err)}`,
      );
      return fallback();
    }
  }

  async ping(): Promise<string> {
    if (this.usingMemoryFallback) return this.memory.ping();
    return this.runRedis(
      'ping',
      async () => {
        const r = await this.backend.ping();
        return typeof r === 'string' ? r : 'PONG';
      },
      () => this.memory.ping(),
    );
  }

  async get(key: string): Promise<string | null> {
    return this.runRedis(
      'get',
      () => this.backend.get(key),
      () => this.memory.get(key),
    );
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    await this.runRedis(
      'set',
      async () => {
        if (this.backend instanceof InMemoryStore) {
          await this.backend.set(key, value, ttlSeconds);
          return;
        }
        if (ttlSeconds) {
          await this.backend.set(key, value, 'EX', ttlSeconds);
        } else {
          await this.backend.set(key, value);
        }
      },
      () => this.memory.set(key, value, ttlSeconds),
    );
  }

  async incr(key: string, ttlSeconds?: number): Promise<number> {
    return this.runRedis(
      'incr',
      async () => {
        if (this.backend instanceof InMemoryStore) {
          return this.backend.incr(key, ttlSeconds);
        }
        const count = await this.backend.incr(key);
        if (count === 1 && ttlSeconds) {
          await this.backend.expire(key, ttlSeconds);
        }
        return count;
      },
      () => this.memory.incr(key, ttlSeconds),
    );
  }

  /**
   * Increment a counter and read its remaining lifetime in one round trip.
   *
   * The rate limiter needs both on every single request, and doing it as
   * separate INCR/EXPIRE/TTL calls would put three network round trips on the
   * hot path of every anonymous GET — enough to undo the work that got those
   * requests down to one Redis command. A MULTI pipelines all three into one.
   *
   * The window is FIXED: `SET key 0 EX ttl NX` starts it only when the key does
   * not exist, and INCR keeps an existing key's expiry. This used to run
   * `EXPIRE key ttl` on every hit, which restarted the 60 s window on every
   * request — so the counter only fell back to zero after a full minute with
   * no traffic at all. Once the storefront's shared bucket (every product
   * render and proxied browser call from the Cloudflare Worker's addresses)
   * passed 300, it stayed at 429 for as long as shoppers kept arriving, and
   * product pages showed "Something went wrong" (26 Nov 2026). Doing both in
   * one MULTI still means a process dying mid-way cannot leave a counter
   * without an expiry.
   */
  async incrWithTtl(
    key: string,
    ttlSeconds: number,
  ): Promise<{ count: number; ttlSeconds: number }> {
    return this.runRedis(
      'incrWithTtl',
      async () => {
        if (this.backend instanceof InMemoryStore) {
          const count = await this.backend.incr(key, ttlSeconds);
          return { count, ttlSeconds: await this.backend.ttl(key) };
        }
        const results = await this.backend
          .multi()
          .set(key, '0', 'EX', ttlSeconds, 'NX')
          .incr(key)
          .ttl(key)
          .exec();
        // A null reply means the transaction was discarded; treat it as a miss
        // rather than guessing, so the caller fails open like any other Redis
        // error rather than blocking traffic on an unreadable counter.
        if (!results) throw new Error('Redis MULTI returned no result');
        const count = Number(results[1]?.[1] ?? 0);
        const remaining = Number(results[2]?.[1] ?? ttlSeconds);
        // -1: a counter left without an expiry (written by an older build or by
        // hand) would block its owner forever. Give it one.
        if (remaining === -1) await this.backend.expire(key, ttlSeconds);
        return { count, ttlSeconds: remaining > 0 ? remaining : ttlSeconds };
      },
      async () => {
        const count = await this.memory.incr(key, ttlSeconds);
        return { count, ttlSeconds: await this.memory.ttl(key) };
      },
    );
  }

  async expire(key: string, ttlSeconds: number): Promise<void> {
    await this.runRedis(
      'expire',
      async () => {
        if (this.backend instanceof InMemoryStore) {
          await this.backend.expire(key, ttlSeconds);
          return;
        }
        await this.backend.expire(key, ttlSeconds);
      },
      () => this.memory.expire(key, ttlSeconds),
    );
  }

  async ttl(key: string): Promise<number> {
    return this.runRedis(
      'ttl',
      () => this.backend.ttl(key),
      () => this.memory.ttl(key),
    );
  }

  async del(key: string): Promise<void> {
    await this.runRedis(
      'del',
      () => this.backend.del(key).then(() => undefined),
      () => this.memory.del(key),
    );
  }

  async scanKeys(pattern: string): Promise<string[]> {
    return this.runRedis(
      'scanKeys',
      async () => {
        if (this.backend instanceof InMemoryStore) {
          return this.backend.scanKeys(pattern);
        }
        const keys: string[] = [];
        let cursor = '0';
        do {
          const [next, batch] = await this.backend.scan(cursor, 'MATCH', pattern, 'COUNT', 200);
          cursor = next;
          keys.push(...batch);
        } while (cursor !== '0');
        return keys;
      },
      () => this.memory.scanKeys(pattern),
    );
  }

  async getJson<T>(key: string): Promise<T | null> {
    const raw = await this.get(key);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      await this.del(key);
      return null;
    }
  }

  async setJson(key: string, value: unknown, ttlSeconds?: number): Promise<void> {
    await this.set(key, JSON.stringify(value), ttlSeconds);
  }

  async onModuleDestroy() {
    if (this.recoveryTimer) {
      clearInterval(this.recoveryTimer);
      this.recoveryTimer = null;
    }
    try {
      await this.backend.quit();
    } catch {
      // ignore shutdown errors
    }
  }
}

function createIoredisClient(
  url: string,
  opts?: { maxRetriesPerRequest?: number | null; blocking?: boolean },
) {
  // `?? 2` would have turned an EXPLICIT null straight back into 2 — nullish
  // coalescing falls back on null, which is exactly the value BullMQ requires.
  // That silently broke every worker in the app: BullMQ refuses a blocking
  // connection whose maxRetriesPerRequest is set, so email, search-sync, AI and
  // media workers all logged "init skipped (non-critical)" and never consumed a
  // job. Read the key's presence, not its truthiness.
  const maxRetriesPerRequest =
    opts && 'maxRetriesPerRequest' in opts ? (opts.maxRetriesPerRequest ?? null) : 2;

  const redis = new Redis(url, {
    maxRetriesPerRequest,
    connectTimeout: 5_000,
    // A blocking worker connection parks on BRPOPLPUSH for far longer than any
    // command timeout, so a 3s cap would abort every poll. Only the ordinary
    // request/response clients get one.
    ...(opts?.blocking ? {} : { commandTimeout: 3_000 }),
    // BullMQ reconnects on its own; dropping commands while offline would lose
    // worker acknowledgements rather than merely delay them.
    enableOfflineQueue: opts?.blocking ?? false,
    lazyConnect: true,
    retryStrategy: (times) => Math.min(times * 200, 5_000),
  });
  redis.on('error', () => {
    // Suppress unhandled ioredis spam; RedisService circuit handles failures.
  });
  return redis;
}

/**
 * Connect and prove the backend can actually serve commands, returning the
 * client or null with the reason.
 *
 * PING alone is not sufficient: an Upstash instance that has exhausted its
 * request quota still answers PING (a cheap, exempt command) while every real
 * command fails with "max requests limit exceeded". A check that only pings
 * reports such a Redis healthy, so BullMQ starts for real and then hangs
 * against a functionally dead backend on every request. A SET+GET+DEL
 * round-trip exercises the actual quota.
 *
 * Shared by the boot path and the recovery probe so the two cannot come to
 * different conclusions about what "available" means.
 */
export async function probeRedis(
  url: string,
): Promise<Redis | null> {
  const redis = createIoredisClient(url);
  try {
    await redis.connect();
    const probeKey = `__boot_probe__:${Date.now()}`;
    await redis.set(probeKey, '1', 'EX', 10);
    await redis.get(probeKey);
    await redis.del(probeKey);
    return redis;
  } catch (err) {
    try {
      redis.disconnect();
    } catch {
      // ignore
    }
    lastProbeError = err instanceof Error ? err.message : String(err);
    return null;
  }
}

let lastProbeError = '';

async function createRedisBackend(config: AppConfigService): Promise<RedisBackend> {
  const logger = new Logger('RedisModule');
  const redis = await probeRedis(config.redisUrl);
  if (redis) {
    logger.log('Connected to Redis (quota check passed)');
    return redis;
  }
  logger.warn(
    `Redis unavailable or quota-exhausted — using in-memory cache (API continues without ` +
      `background queues; retrying every ${RECOVERY_PROBE_MS / 1000}s). ${lastProbeError}`,
  );
  return new InMemoryStore();
}

/**
 * Shared BullMQ ioredis factory — maxRetriesPerRequest must be null for BullMQ,
 * and worker connections additionally must not carry a command timeout.
 */
export function createBullMqConnection(redisUrl: string, blocking = false): Redis {
  return createIoredisClient(redisUrl, { maxRetriesPerRequest: null, blocking });
}

@Global()
@Module({
  providers: [
    {
      provide: REDIS_CLIENT,
      inject: [AppConfigService],
      useFactory: createRedisBackend,
    },
    RedisService,
  ],
  exports: [RedisService, REDIS_CLIENT],
})
export class RedisModule {}
