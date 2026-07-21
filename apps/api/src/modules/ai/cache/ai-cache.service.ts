import { Injectable } from '@nestjs/common';
import { AppConfigService } from '../../../config/config.service';
import { RedisService } from '../../../redis/redis.module';

@Injectable()
export class AiCacheService {
  constructor(
    private readonly config: AppConfigService,
    private readonly redis: RedisService,
  ) {}

  async stats() {
    const keys = await this.redis.scanKeys('ai:resp:*');
    return {
      enabled: this.config.ai.cacheEnabled,
      ttlSeconds: this.config.ai.cacheTtlSeconds,
      responseCacheKeys: keys.length,
      usingMemoryFallback: this.redis.usingMemoryFallback,
    };
  }

  async invalidate(pattern = 'ai:resp:*') {
    const keys = await this.redis.scanKeys(pattern);
    await Promise.all(keys.map((key) => this.redis.del(key)));
    return { cleared: keys.length, pattern };
  }
}
