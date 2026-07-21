import { Injectable } from '@nestjs/common';
import { QUEUE_NAMES } from '../../../common/constants';
import { QueueService } from '../../../queue/queue.module';
import { QueueEngineService } from './queue-engine.service';

/** Phase 17.4 — registry of enterprise background job domains */
export const BACKGROUND_JOB_DOMAINS = [
  {
    domain: 'email',
    queue: QUEUE_NAMES.EMAIL,
    description: 'OTP, password reset, verify email, suspicious login',
    jobs: ['otp', 'password-reset', 'verify-email', 'suspicious-login'],
    blockingUserRequest: false,
  },
  {
    domain: 'ai',
    queue: QUEUE_NAMES.AI,
    description: 'AI gateway completion + bulk prompt jobs',
    jobs: ['gateway_complete', 'bulk_prompt'],
    blockingUserRequest: false,
  },
  {
    domain: 'search',
    queue: QUEUE_NAMES.SEARCH_SYNC,
    description: 'Meilisearch product/category/brand/collection/blog indexing',
    jobs: ['product:upsert', 'category:upsert', 'brand:upsert', 'collection:upsert', 'blog:upsert'],
    blockingUserRequest: false,
  },
  {
    domain: 'seo',
    queue: QUEUE_NAMES.SEO,
    description: 'Sitemap generation + SEO cache invalidation',
    jobs: ['sitemap:upsert', 'sitemap:delete', 'sitemap:drain', 'meta:invalidate'],
    blockingUserRequest: false,
  },
  {
    domain: 'analytics',
    queue: QUEUE_NAMES.ANALYTICS,
    description: 'Event processing, KPI rollups, exports, alerts, incremental aggregates',
    jobs: ['process-event', 'kpi-rollup', 'export-report', 'evaluate-alerts', 'incremental-aggregate'],
    blockingUserRequest: false,
  },
  {
    domain: 'media',
    queue: QUEUE_NAMES.MEDIA_PROCESS,
    description: 'Image variant generation',
    jobs: ['process'],
    blockingUserRequest: false,
  },
  {
    domain: 'marketing',
    queue: QUEUE_NAMES.MARKETING,
    description: 'Marketing automation + cart abandonment',
    jobs: ['process-event', 'check-cart-abandonment', 'analytics-rollup'],
    blockingUserRequest: false,
  },
  {
    domain: 'cx',
    queue: QUEUE_NAMES.CX,
    description: 'CX events, co-purchase refresh, AI score batch',
    jobs: ['process-event', 'recommendation-rollup', 'refresh-copurchase', 'ai-score-batch'],
    blockingUserRequest: false,
  },
  {
    domain: 'performance',
    queue: QUEUE_NAMES.PERFORMANCE,
    description: 'Metric snapshot persistence',
    jobs: ['persist-snapshots'],
    blockingUserRequest: false,
  },
] as const;

@Injectable()
export class BackgroundJobsRegistryService {
  constructor(
    private readonly queue: QueueService,
    private readonly queueEngine: QueueEngineService,
  ) {}

  listDomains() {
    return BACKGROUND_JOB_DOMAINS.map((d) => ({
      ...d,
      queueEnabled: this.queue.enabled,
    }));
  }

  async getDomainStatus() {
    const overview = await this.queueEngine.getOverview();
    return BACKGROUND_JOB_DOMAINS.map((domain) => {
      const stats = overview.queues.find((q) => q.name === domain.queue);
      return {
        ...domain,
        queueEnabled: this.queue.enabled,
        waiting: stats?.waiting ?? 0,
        active: stats?.active ?? 0,
        failed: stats?.failed ?? 0,
        paused: stats?.paused ?? false,
        healthy: this.queue.enabled && !(stats?.paused) && (stats?.failed ?? 0) < 50,
      };
    });
  }
}
