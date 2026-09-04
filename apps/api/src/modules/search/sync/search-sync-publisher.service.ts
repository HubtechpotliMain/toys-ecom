import { Injectable, Logger } from '@nestjs/common';
import { QUEUE_NAMES } from '../../../common/constants';
import { QueueService } from '../../../queue/queue.module';
import { SearchGatewayService } from '../engines/search-gateway.service';
import { SearchRepository } from '../search.repository';
import type { SearchEntityType, SearchSyncEvent, SearchSyncJobPayload } from './search-sync.types';

@Injectable()
export class SearchSyncPublisherService {
  private readonly logger = new Logger(SearchSyncPublisherService.name);

  constructor(
    private readonly repo: SearchRepository,
    private readonly queue: QueueService,
    private readonly gateway: SearchGatewayService,
  ) {}

  /**
   * Persist + enqueue search sync. Never throws — catalog writes must succeed
   * even when Meili/queues/Redis/DB audit table are unavailable.
   */
  async publish(event: SearchSyncEvent) {
    // No engine, no consumer: SearchIndexService does not register a worker
    // while Meilisearch is disabled, so every job persisted here would sit in
    // search_sync_queue (12k pending rows in production by Sept 2026) and in
    // the Redis queue forever. Enabling Meilisearch later needs a full reindex
    // (IndexManagerService) anyway, not a replay of stale per-row events.
    if (!this.gateway.enabled) return null;
    try {
      const [row] = await this.repo.enqueueSyncJob({
        entityType: event.entityType,
        entityId: event.entityId,
        action: event.action,
        source: event.source ?? null,
      });

      if (!row) {
        this.logger.warn(`Failed to persist search sync job for ${event.entityType}:${event.entityId}`);
        return null;
      }

      const payload: SearchSyncJobPayload = {
        queueId: row.id,
        entityType: event.entityType,
        entityId: event.entityId,
        action: event.action,
        source: event.source,
      };

      await this.queue.addJob(
        QUEUE_NAMES.SEARCH_SYNC,
        `${event.entityType}:${event.action}`,
        payload,
        {
          attempts: 5,
          backoff: { type: 'exponential', delay: 2000 },
        },
      );

      return row;
    } catch (err) {
      this.logger.warn(
        `Search sync publish skipped for ${event.entityType}:${event.entityId}: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
      return null;
    }
  }

  publishUpsert(entityType: SearchEntityType, entityId: string, source = 'catalog') {
    return this.publish({ entityType, entityId, action: 'upsert', source });
  }

  publishDelete(entityType: SearchEntityType, entityId: string, source = 'catalog') {
    return this.publish({ entityType, entityId, action: 'delete', source });
  }

  publishProductUpsert(productId: string, source = 'catalog') {
    return this.publishUpsert('product', productId, source);
  }

  publishProductDelete(productId: string, source = 'catalog') {
    return this.publishDelete('product', productId, source);
  }
}
