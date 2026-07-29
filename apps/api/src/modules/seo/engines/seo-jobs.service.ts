import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { QUEUE_NAMES } from '../../../common/constants';
import { softModuleInit } from '../../../common/utils/soft-module-init';
import { QueueService } from '../../../queue/queue.module';
import { SitemapEngineService } from './sitemap-engine.service';
import { CacheEngineService } from '../../performance/engines/cache-engine.service';

export type SeoJobPayload = {
  entityType?: string;
  entityId?: string;
  action?: string;
  batch?: boolean;
};

/**
 * Phase 17.4 — SEO background processing
 * Sitemap queue + cache invalidation run asynchronously so publish paths stay fast.
 */
@Injectable()
export class SeoJobsService implements OnModuleInit {
  private readonly logger = new Logger(SeoJobsService.name);

  constructor(
    private readonly queue: QueueService,
    private readonly sitemap: SitemapEngineService,
    private readonly cacheEngine: CacheEngineService,
  ) {}

  async onModuleInit() {
    await softModuleInit(this.logger, 'SeoJobsService', () => {
      if (!this.queue.enabled) {
        this.logger.warn('SEO queue disabled (Redis unavailable)');
        return;
      }

      this.queue.registerWorker<SeoJobPayload>(
        QUEUE_NAMES.SEO,
        async (job) => {
          if (job.name === 'sitemap:process-batch' || job.name === 'sitemap:drain') {
            const count = await this.sitemap.processPendingQueue();
            await this.cacheEngine.invalidateNamespace('seo', 'seo_sitemap_batch');
            this.logger.debug(`SEO sitemap batch processed ${count} items`);
            return;
          }

          if (job.name === 'sitemap:upsert' || job.name === 'sitemap:delete') {
            // Entity already persisted to DB queue by enqueue(); drain pending.
            await this.sitemap.processPendingQueue();
            await this.cacheEngine.invalidateNamespace('seo', job.name);
            return;
          }

          if (job.name === 'meta:invalidate') {
            await this.cacheEngine.invalidateNamespace('seo', 'seo_meta_invalidate');
          }
        },
        2,
      );

      // Periodic drain so DB sitemap rows never stall
      void this.queue.addJob(
        QUEUE_NAMES.SEO,
        'sitemap:drain',
        { batch: true },
        { repeat: { every: 5 * 60 * 1000 } },
      );

      this.logger.log('SEO background worker registered');
    });
  }

  async enqueueSitemapJob(entityType: string, entityId: string, action = 'upsert') {
    await this.sitemap.enqueue(entityType, entityId, action);
    if (!this.queue.enabled) {
      // Fallback: process inline when Redis is down
      await this.sitemap.processPendingQueue();
      return { queued: false, processedInline: true };
    }
    await this.queue.addJob(
      QUEUE_NAMES.SEO,
      `sitemap:${action}`,
      { entityType, entityId, action },
      { attempts: 3, backoff: { type: 'exponential', delay: 2000 } },
    );
    return { queued: true };
  }

  enqueueMetaInvalidation() {
    if (!this.queue.enabled) {
      return this.cacheEngine.invalidateNamespace('seo', 'seo_meta_inline');
    }
    return this.queue.addJob(QUEUE_NAMES.SEO, 'meta:invalidate', {});
  }
}
