import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { QUEUE_NAMES } from '../../../common/constants';
import { softModuleInit } from '../../../common/utils/soft-module-init';
import { QueueService } from '../../../queue/queue.module';
import { SEARCH_INDEXES, type SearchIndexName } from '../search.constants';
import { SearchRepository } from '../search.repository';
import { IndexManagerService } from '../engines/index-manager.service';
import { SearchCacheService } from '../engines/search-cache.service';
import { SearchGatewayService } from '../engines/search-gateway.service';
import type { SearchEntityType, SearchSyncJobPayload } from './search-sync.types';

const ENTITY_INDEX: Record<SearchEntityType, SearchIndexName> = {
  product: SEARCH_INDEXES.products,
  category: SEARCH_INDEXES.categories,
  brand: SEARCH_INDEXES.brands,
  collection: SEARCH_INDEXES.collections,
  blog: SEARCH_INDEXES.blogs,
};

@Injectable()
export class SearchIndexService implements OnModuleInit {
  private readonly logger = new Logger(SearchIndexService.name);

  constructor(
    private readonly queue: QueueService,
    private readonly repo: SearchRepository,
    private readonly indexManager: IndexManagerService,
    private readonly gateway: SearchGatewayService,
    private readonly cache: SearchCacheService,
  ) {}

  async onModuleInit() {
    await softModuleInit(this.logger, 'SearchIndexService', async () => {
      if (!this.gateway.enabled) {
        this.logger.warn('Search sync worker skipped — Meilisearch disabled');
        return;
      }
      this.queue.registerWorker<SearchSyncJobPayload>(
        QUEUE_NAMES.SEARCH_SYNC,
        async (job) => this.processJob(job.data),
        2,
      );

      try {
        await this.recoverPendingJobs();
      } catch (err) {
        this.logger.warn(`Search sync recovery skipped: ${String(err)}`);
      }
    });
  }

  private async recoverPendingJobs() {
    const pending = await this.repo.listPendingSyncJobs(200);
    if (!pending.length) return;

    this.logger.log(`Recovering ${pending.length} pending search sync jobs`);
    for (const row of pending) {
      await this.queue.addJob(
        QUEUE_NAMES.SEARCH_SYNC,
        `${row.entityType}:${row.action}`,
        {
          queueId: row.id,
          entityType: row.entityType as SearchEntityType,
          entityId: row.entityId,
          action: row.action as 'upsert' | 'delete',
          source: row.source ?? undefined,
        },
        {
          attempts: 5,
          backoff: { type: 'exponential', delay: 2000 },
        },
      );
    }
  }

  async processJob(payload: SearchSyncJobPayload) {
    await this.repo.markSyncProcessing(payload.queueId);

    try {
      if (payload.action === 'delete') {
        await this.gateway.deleteDocument(ENTITY_INDEX[payload.entityType], payload.entityId);
      } else {
        await this.upsertEntity(payload.entityType, payload.entityId);
      }

      await this.repo.markSyncCompleted(payload.queueId);
      await this.cache.invalidateAllSearch('search_index_sync');
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await this.repo.markSyncFailed(payload.queueId, message);
      throw err;
    }
  }

  private async upsertEntity(entityType: SearchEntityType, entityId: string) {
    switch (entityType) {
      case 'product':
        await this.indexManager.syncProduct(entityId);
        break;
      case 'category':
        await this.indexManager.syncCategory(entityId);
        break;
      case 'brand':
        await this.indexManager.syncBrand(entityId);
        break;
      case 'collection':
        await this.indexManager.syncCollection(entityId);
        break;
      case 'blog':
        await this.indexManager.syncBlog(entityId);
        break;
      default:
        throw new Error(`Unknown search entity type: ${entityType}`);
    }
  }
}
