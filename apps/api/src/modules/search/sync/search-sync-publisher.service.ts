import { Injectable, Logger } from '@nestjs/common';
import { QUEUE_NAMES } from '../../../common/constants';
import { QueueService } from '../../../queue/queue.module';
import { SearchRepository } from '../search.repository';
import type { SearchEntityType, SearchSyncAction, SearchSyncEvent, SearchSyncJobPayload } from './search-sync.types';

@Injectable()
export class SearchSyncPublisherService {
  private readonly logger = new Logger(SearchSyncPublisherService.name);

  constructor(
    private readonly repo: SearchRepository,
    private readonly queue: QueueService,
  ) {}

  async publish(event: SearchSyncEvent) {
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
