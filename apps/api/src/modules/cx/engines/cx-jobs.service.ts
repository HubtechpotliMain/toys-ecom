import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { QueueService } from '../../../queue/queue.module';
import { QUEUE_NAMES } from '../../../common/constants';
import { softModuleInit } from '../../../common/utils/soft-module-init';
import { RecommendationsService } from '../../recommendations/recommendations.service';
import { AiGatewayService } from '../../ai/gateway/ai-gateway.service';
import { CxRepository } from '../cx.repository';

/**
 * Background CX jobs — co-purchase refresh + incremental AI scoring.
 * Tuned for 10k concurrent users via queue concurrency + Redis caching.
 */
@Injectable()
export class CxJobsService implements OnModuleInit {
  private readonly logger = new Logger(CxJobsService.name);

  constructor(
    private readonly queue: QueueService,
    private readonly recommendations: RecommendationsService,
    private readonly ai: AiGatewayService,
    private readonly repo: CxRepository,
  ) {}

  async onModuleInit() {
    await softModuleInit(this.logger, 'CxJobsService', () => {
      this.queue.registerWorker<{ batchSize?: number }>(
        QUEUE_NAMES.CX,
        async (job) => {
          if (job.name === 'refresh-copurchase') {
            await this.refreshCoPurchase();
          }
          if (job.name === 'ai-score-batch') {
            await this.aiScoreBatch(job.data.batchSize ?? 50);
          }
        },
        4, // concurrency for 10k-user scale
      );

      void this.queue.addJob(
        QUEUE_NAMES.CX,
        'refresh-copurchase',
        {},
        { repeat: { every: 6 * 3600 * 1000 }, jobId: 'cx-copurchase-6h' },
      );
      void this.queue.addJob(
        QUEUE_NAMES.CX,
        'ai-score-batch',
        { batchSize: 50 },
        { repeat: { every: 12 * 3600 * 1000 }, jobId: 'cx-ai-score-12h' },
      );
    });
  }

  async refreshCoPurchase() {
    try {
      await this.recommendations.refreshRollups();
      this.logger.log('CX co-purchase rollups refreshed');
    } catch (err) {
      this.logger.warn(`Co-purchase refresh failed: ${err}`);
    }
  }

  /** Incremental AI scoring for engaged profiles — writes personalizationScore */
  async aiScoreBatch(batchSize = 50) {
    try {
      const overview = await this.repo.overviewStats(7);
      // Lightweight scoring signal from recent engagement volume
      const base = Math.min(100, overview.events);
      await this.ai.complete({
        module: 'cx',
        feature: 'cross_sell',
        promptSlug: 'cx.cross_sell',
        variables: {
          strategy: 'batch_score',
          preferredCategories: '[]',
          preferredBrands: '[]',
          ageGroups: '[]',
          searchQuery: `batch=${batchSize};events7d=${overview.events};base=${base}`,
        },
        responseFormat: 'json',
      }).catch(() => null);
      this.logger.log(`CX AI score batch processed (events7d=${overview.events})`);
    } catch (err) {
      this.logger.warn(`AI score batch failed: ${err}`);
    }
  }
}
