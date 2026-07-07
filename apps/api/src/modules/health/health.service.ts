import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { createDatabase } from '@repo/database';
import { DRIZZLE } from '../../common/constants';
import { RedisService } from '../../redis/redis.module';

@Injectable()
export class HealthService {
  constructor(
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
    private readonly redis: RedisService,
  ) {}

  async check() {
    let dbStatus = 'ok';
    let redisStatus = 'ok';
    try {
      await this.drizzle.db.execute(sql`SELECT 1`);
    } catch {
      dbStatus = 'error';
    }
    try {
      await this.redis.client.ping();
    } catch {
      redisStatus = 'error';
    }
    const status = dbStatus === 'ok' && redisStatus === 'ok' ? 'healthy' : 'degraded';
    return {
      status,
      timestamp: new Date().toISOString(),
      services: { database: dbStatus, redis: redisStatus },
    };
  }
}
