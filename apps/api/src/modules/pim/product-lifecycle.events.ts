/**
 * Product lifecycle event bus (Patch 0).
 *
 * Product Updated
 *   → ProductView cache invalidate (Phase 2 Redis)
 *   → Search sync queue (Meilisearch)
 *   → ISR / cache tags (storefront)
 *   → Recommendations refresh (Phase 6)
 *
 * Never block product saves on downstream work.
 */

import { Injectable, Logger, Optional } from '@nestjs/common';
import { SearchSyncPublisherService } from '../search/sync/search-sync-publisher.service';
import { buildSearchIndexEvent, type SearchIndexEventType } from './search-index.events';

export type ProductLifecycleEvent =
  | 'product.updated'
  | 'seo.updated'
  | 'content.updated'
  | 'attributes.updated'
  | 'media.updated'
  | 'compliance.updated'
  | 'product.published'
  | 'product.unpublished';

const TO_SEARCH: Record<ProductLifecycleEvent, SearchIndexEventType> = {
  'product.updated': 'product.updated',
  'seo.updated': 'seo.updated',
  'content.updated': 'content.updated',
  'attributes.updated': 'attributes.updated',
  'media.updated': 'product.updated',
  'compliance.updated': 'product.updated',
  'product.published': 'product.published',
  'product.unpublished': 'product.unpublished',
};

@Injectable()
export class ProductLifecycleEvents {
  private readonly logger = new Logger(ProductLifecycleEvents.name);

  constructor(@Optional() private readonly searchSync?: SearchSyncPublisherService) {}

  /**
   * Fire-and-forget. Safe to call from any PIM write path.
   */
  emit(event: ProductLifecycleEvent, productId: string) {
    const envelope = buildSearchIndexEvent(TO_SEARCH[event], productId);
    void this.fanOut(envelope.type, productId).catch((err) => {
      this.logger.warn(`Lifecycle emit failed ${event}:${productId}: ${err instanceof Error ? err.message : String(err)}`);
    });
  }

  private async fanOut(type: SearchIndexEventType, productId: string) {
    // Search index (async queue — never awaits Meili)
    if (this.searchSync) {
      if (type === 'product.deleted' || type === 'product.unpublished') {
        await this.searchSync.publishProductDelete(productId, `pim:${type}`);
      } else {
        await this.searchSync.publishProductUpsert(productId, `pim:${type}`);
      }
    }

    // ProductView cache + ISR hooks — wired in Phase 2/5
    // await this.cache.del(`productview:v1:${productId}`);
    // await this.revalidate.tag(`product:${productId}`);
  }
}
