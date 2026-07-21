import { Global, Inject, Injectable, Logger, Module, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';
import { AppConfigService } from '../config/config.service';
import { REDIS_CLIENT } from '../common/constants';
import { InMemoryStore } from './in-memory-store';

export type RedisBackend = Redis | InMemoryStore;

@Injectable()
export class RedisService implements OnModuleDestroy {
  readonly usingMemoryFallback: boolean;

  constructor(@Inject(REDIS_CLIENT) private readonly backend: RedisBackend) {
    this.usingMemoryFallback = backend instanceof InMemoryStore;
  }

  get client(): RedisBackend {
    return this.backend;
  }

  async get(key: string): Promise<string | null> {
    return this.backend.get(key);
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (this.backend instanceof InMemoryStore) {
      await this.backend.set(key, value, ttlSeconds);
      return;
    }
    if (ttlSeconds) {
      await this.backend.set(key, value, 'EX', ttlSeconds);
    } else {
      await this.backend.set(key, value);
    }
  }

  /** Atomic increment — prefers Redis INCR; falls back for in-memory store */
  async incr(key: string, ttlSeconds?: number): Promise<number> {
    if (this.backend instanceof InMemoryStore) {
      return this.backend.incr(key, ttlSeconds);
    }
    const count = await this.backend.incr(key);
    if (count === 1 && ttlSeconds) {
      await this.backend.expire(key, ttlSeconds);
    }
    return count;
  }

  async expire(key: string, ttlSeconds: number): Promise<void> {
    if (this.backend instanceof InMemoryStore) {
      await this.backend.expire(key, ttlSeconds);
      return;
    }
    await this.backend.expire(key, ttlSeconds);
  }

  async ttl(key: string): Promise<number> {
    if (this.backend instanceof InMemoryStore) {
      return this.backend.ttl(key);
    }
    return this.backend.ttl(key);
  }

  async del(key: string): Promise<void> {
    await this.backend.del(key);
  }

  async scanKeys(pattern: string): Promise<string[]> {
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
  }

  async getJson<T>(key: string): Promise<T | null> {
    const raw = await this.get(key);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      // If cache is corrupted / non-JSON (e.g. old format), drop it and fall back to DB.
      await this.del(key);
      return null;
    }
  }

  async setJson(key: string, value: unknown, ttlSeconds?: number): Promise<void> {
    await this.set(key, JSON.stringify(value), ttlSeconds);
  }

  async onModuleDestroy() {
    await this.backend.quit();
  }
}

async function createRedisBackend(config: AppConfigService): Promise<RedisBackend> {
  const logger = new Logger('RedisModule');
  const redis = new Redis(config.redisUrl, {
    maxRetriesPerRequest: 1,
    retryStrategy: () => null,
    lazyConnect: true,
    enableOfflineQueue: false,
  });

  redis.on('error', () => {
    // Suppress unhandled ioredis error spam when Redis is down.
  });

  try {
    await redis.connect();
    await redis.ping();
    logger.log('Connected to Redis');
    return redis;
  } catch {
    redis.disconnect();
    logger.warn('Redis unavailable — using in-memory cache (fine for local dev)');
    return new InMemoryStore();
  }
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
