import { Injectable, Logger } from '@nestjs/common';
import { AnalyticsRepository } from '../analytics.repository';
import { RedisService } from '../../../redis/redis.module';

@Injectable()
export class KpiRollupService {
  private readonly logger = new Logger(KpiRollupService.name);

  constructor(
    private readonly repo: AnalyticsRepository,
    private readonly redis: RedisService,
  ) {}

  async runDaily(date?: string) {
    const target = date ?? new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    try {
      const result = await this.repo.rollupCommerceKpis(target);
      await this.redis.del('analytics:admin-dashboard-stats');
      this.logger.log(`KPI rollup completed for ${target}: orders=${result.orders}`);
      return { date: target, ...result };
    } catch (err) {
      this.logger.warn(`KPI rollup failed for ${target}: ${String(err)}`);
      throw err;
    }
  }
}
