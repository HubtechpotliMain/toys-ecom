import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { createDatabase } from '@repo/database';
import { DRIZZLE } from '../../common/constants';
import { RedisService } from '../../redis/redis.module';
import { AppConfigService } from '../../config/config.service';
import { QueueService } from '../../queue/queue.module';

type DepStatus = 'healthy' | 'degraded' | 'offline';

@Injectable()
export class HealthService {
  private readonly startedAt = Date.now();

  constructor(
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
    private readonly redis: RedisService,
    private readonly config: AppConfigService,
    private readonly queues: QueueService,
  ) {}

  live() {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }

  async check() {
    const database = await this.checkDatabase();
    const redis = this.checkRedis();
    const meilisearch = await this.checkMeilisearch();
    const storage = this.checkStorage();

    let status: DepStatus = 'healthy';
    if (database === 'offline') status = 'offline';
    else if (database !== 'healthy' || redis !== 'healthy' || storage === 'offline') {
      status = 'degraded';
    } else if (redis !== 'healthy') {
      status = 'degraded';
    }
    if (database === 'healthy' && redis !== 'healthy') status = 'degraded';

    const mem = process.memoryUsage();
    return {
      status,
      database,
      redis,
      meilisearch,
      storage,
      uptime: Math.floor((Date.now() - this.startedAt) / 1000),
      memory: { rss: mem.rss, heapUsed: mem.heapUsed },
      version: process.env.RAILWAY_GIT_COMMIT_SHA || process.env.GIT_SHA || 'dev',
      timestamp: new Date().toISOString(),
      services: {
        database,
        redis,
        redisMemoryFallback: this.redis.usingMemoryFallback,
        redisQuotaExceeded: this.redis.quotaExceeded,
        redisCircuit: this.redis.circuitState,
        meilisearch,
        storage,
        bullmqConnections: this.queues.bullmqConnections,
        queuesEnabled: this.queues.enabled,
        searchEnabled: this.config.searchEnabled,
        // Whether RESEND_API_KEY is present. Without it every transactional
        // email — most importantly the sign-in OTP — is silently dropped, and
        // that was invisible from the outside. Reports configuration only; it
        // never exposes the key itself.
        emailProvider: this.config.resend.apiKey ? 'configured' : 'missing',
        emailFrom: this.config.resend.fromAddress,
      },
    };
  }

  private async checkDatabase(): Promise<DepStatus> {
    try {
      await this.drizzle.db.execute(sql`SELECT 1`);
      return 'healthy';
    } catch {
      return 'offline';
    }
  }

  private checkRedis(): DepStatus {
    if (this.redis.usingMemoryFallback) return 'degraded';
    if (this.redis.circuitState === 'open') return 'degraded';
    if (this.redis.quotaExceeded) return 'degraded';
    return 'healthy';
  }

  private async checkMeilisearch(): Promise<DepStatus | 'disabled'> {
    if (!this.config.searchEnabled || !this.config.meilisearchHost) return 'disabled';
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 3_000);
      const res = await fetch(`${this.config.meilisearchHost}/health`, {
        signal: ctrl.signal,
      });
      clearTimeout(t);
      return res.ok ? 'healthy' : 'degraded';
    } catch {
      return 'offline';
    }
  }

  private checkStorage(): DepStatus {
    const r2 = this.config.r2;
    if (r2.accountId && r2.accessKeyId && r2.secretAccessKey) return 'healthy';
    return 'degraded';
  }
}
