import { Injectable, NotFoundException } from '@nestjs/common';
import { AiPlatformRepository } from '../ai-platform.repository';
import { ProviderManagerService } from '../providers/provider-manager.service';
import { AiCacheService } from '../cache/ai-cache.service';
import { AiCostService } from '../cost/ai-cost.service';

@Injectable()
export class AiAnalyticsService {
  constructor(
    private readonly repo: AiPlatformRepository,
    private readonly providerManager: ProviderManagerService,
    private readonly cache: AiCacheService,
    private readonly costService: AiCostService,
  ) {}

  async dashboard(days = 30) {
    const [overview, daily, byFeature, byPrompt, byProvider, byModule, cacheStats] = await Promise.all([
      this.repo.analyticsOverview(days),
      this.repo.analyticsDailyRequests(days),
      this.repo.analyticsByFeature(days),
      this.repo.analyticsByPrompt(days),
      this.repo.analyticsProviderHealth(days),
      this.repo.costByModule(days),
      this.cache.stats(),
    ]);

    const providerRuntime = this.providerManager.list();
    const health = {
      gateway: 'ok',
      providers: providerRuntime,
      cache: cacheStats,
    };

    return {
      overview,
      daily,
      byFeature,
      byPrompt,
      byProvider,
      byModule,
      health,
    };
  }

  usage(days = 30) {
    return this.repo.usageSummary(days);
  }

  costSummary(days = 30) {
    return this.costService.summary(days);
  }

  prompts(days = 30) {
    return this.repo.analyticsByPrompt(days);
  }

  providerHealth(days = 7) {
    return this.repo.analyticsProviderHealth(days);
  }

  async logDetail(id: string) {
    const [row] = await this.repo.findRequestLogById(id);
    if (!row) throw new NotFoundException('Log not found');
    return row;
  }
}
