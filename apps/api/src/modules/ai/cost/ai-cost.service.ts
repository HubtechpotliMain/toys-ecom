import { Injectable } from '@nestjs/common';
import { AiPlatformRepository } from '../ai-platform.repository';

@Injectable()
export class AiCostService {
  constructor(private readonly repo: AiPlatformRepository) {}

  summary(days = 30) {
    return this.repo.usageSummary(days);
  }

  daily(days = 30) {
    return this.repo.costDailyBreakdown(days);
  }

  byModule(days = 30) {
    return this.repo.costByModule(days);
  }

  byProvider(days = 30) {
    return this.repo.costByProvider(days);
  }

  async rollupRecent(days = 1) {
    const rolled = await this.repo.rollupCostDaily(days);
    return { rolled };
  }
}
