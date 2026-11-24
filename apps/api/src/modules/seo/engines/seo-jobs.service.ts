import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { QUEUE_NAMES } from '../../../common/constants';
import { softModuleInit } from '../../../common/utils/soft-module-init';
import { QueueService } from '../../../queue/queue.module';
import { SitemapEngineService } from './sitemap-engine.service';
import { CacheEngineService } from '../../performance/engines/cache-engine.service';
import { SeoHealthService } from '../health/seo-health.service';

import { GoogleSeoService } from '../google/google-seo.service';

export const SEO_HEALTH_JOB = 'seo:daily-health';
export const SEO_GOOGLE_JOB = 'seo:google-weekly';
const DAY_MS = 24 * 60 * 60 * 1000;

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
    private readonly health: SeoHealthService,
    private readonly google: GoogleSeoService,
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
            return;
          }

          if (job.name === SEO_HEALTH_JOB) {
            await this.health.run();
            return;
          }

          if (job.name === SEO_GOOGLE_JOB) {
            await this.google.sync();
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

      // Daily health snapshot. A stable jobId keeps one schedule across deploys.
      void this.queue.addJob(
        QUEUE_NAMES.SEO,
        SEO_HEALTH_JOB,
        {},
        { repeat: { every: DAY_MS }, jobId: 'seo-daily-health', attempts: 2, backoff: { type: 'exponential', delay: 60_000 } },
      );

      // Weekly Search Console / GA4 / PageSpeed pull, only once a source has credentials.
      if (this.google.anyConfigured) {
        void this.queue.addJob(QUEUE_NAMES.SEO, SEO_GOOGLE_JOB, {}, { repeat: { every: 7 * DAY_MS }, jobId: 'seo-google-weekly', attempts: 2 });
      }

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

  /**
   * Starts a health run now. Queued when a worker exists so the admin request
   * returns at once; run inline (without alerting twice) when it does not.
   */
  async enqueueHealthRun(): Promise<{ queued: boolean }> {
    if (this.queue.enabled) {
      const job = await this.queue.addJob(QUEUE_NAMES.SEO, SEO_HEALTH_JOB, {}, { attempts: 1 });
      if (job) return { queued: true };
    }
    void this.health.run().catch((err) => this.logger.warn(`Inline SEO health run failed: ${String(err)}`));
    return { queued: false };
  }

  enqueueMetaInvalidation() {
    if (!this.queue.enabled) {
      return this.cacheEngine.invalidateNamespace('seo', 'seo_meta_inline');
    }
    return this.queue.addJob(QUEUE_NAMES.SEO, 'meta:invalidate', {});
  }
}
