import { Global, Inject, Injectable, Logger, Module, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';
import { AppConfigService } from '../config/config.service';
import { REDIS_CLIENT } from '../common/constants';
import { InMemoryStore } from './in-memory-store';
import { RedisCircuitBreaker } from './redis-circuit-breaker';

export type RedisBackend = Redis | InMemoryStore;

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  readonly usingMemoryFallback: boolean;
  readonly circuit = new RedisCircuitBreaker();
  /** In-process fallback used when circuit is OPEN or Redis ops fail. */
  private readonly memory = new InMemoryStore();

  constructor(@Inject(REDIS_CLIENT) private readonly backend: RedisBackend) {
    this.usingMemoryFallback = backend instanceof InMemoryStore;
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
      this.circuit.recordSuccess();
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

async function createRedisBackend(config: AppConfigService): Promise<RedisBackend> {
  const logger = new Logger('RedisModule');
  const redis = createIoredisClient(config.redisUrl);

  try {
    await redis.connect();
    // PING alone is not sufficient here: an Upstash instance that has
    // exhausted its request quota still answers PING successfully (cheap/
    // exempt command) while every real command (GET/SET/EVALSHA/...) fails
    // with "max requests limit exceeded". A boot check that only pings would
    // report this Redis as healthy, so QueueService/BullMQ start for real —
    // and then hang/retry against a functionally-dead backend on every
    // request. A real SET+GET+DEL round-trip exercises the actual quota.
    const probeKey = `__boot_probe__:${Date.now()}`;
    await redis.set(probeKey, '1', 'EX', 10);
    await redis.get(probeKey);
    await redis.del(probeKey);
    logger.log('Connected to Redis (quota check passed)');
    return redis;
  } catch (err) {
    try {
      redis.disconnect();
    } catch {
      // ignore
    }
    logger.warn(
      `Redis unavailable or quota-exhausted — using in-memory cache (API continues without background queues). ${err instanceof Error ? err.message : String(err)}`,
    );
    return new InMemoryStore();
  }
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
