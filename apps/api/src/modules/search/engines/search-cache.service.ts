import { Injectable } from '@nestjs/common';
import { RedisService } from '../../../redis/redis.module';
import { CACHE_TTL } from '../../../common/constants';
import { CacheEngineService } from '../../performance/engines/cache-engine.service';

@Injectable()
export class SearchCacheService {
  private readonly prefix = 'search:';

  constructor(
    private readonly redis: RedisService,
    private readonly cacheEngine: CacheEngineService,
  ) {}

  private key(type: string, id: string) {
    return `${this.prefix}${type}:${id}`;
  }

  async get<T>(type: string, id: string): Promise<T | null> {
    const cached = await this.redis.getJson<T>(this.key(type, id));
    this.cacheEngine.recordCacheAccess('search', cached != null);
    return cached;
  }

  async set(type: string, id: string, value: unknown, ttl: number = CACHE_TTL.SHORT) {
    await this.redis.setJson(this.key(type, id), value, ttl);
  }

  async invalidate(type: string, id: string) {
    await this.redis.del(this.key(type, id));
  }

  async invalidatePattern(type: string) {
    await this.cacheEngine.invalidatePattern(`${this.prefix}${type}:*`, `search_${type}`);
  }

  async invalidateAllSearch(triggeredBy = 'search_write') {
    return this.cacheEngine.invalidateSearchCache(triggeredBy);
  }

  buildCacheKey(query: string, filters: Record<string, unknown>, limit: number, offset: number) {
    const filterStr = JSON.stringify(filters);
    return `${query}:${filterStr}:${limit}:${offset}`.toLowerCase().slice(0, 200);
  }
}
