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

import { forwardRef, Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { CatalogCacheService } from '../catalog/catalog-cache.service';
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

  constructor(
    @Optional() private readonly searchSync?: SearchSyncPublisherService,
    @Optional()
    @Inject(forwardRef(() => CatalogCacheService))
    private readonly catalogCache?: CatalogCacheService,
  ) {}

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
    // Cached product payloads first. The assembled PDP is cached under
    // `catalog:pdp:{id|slug}` (60s Redis + 30s in-process) and is what BOTH
    // the storefront and the admin wizard read back. Until this was wired,
    // every PIM write (SEO, keywords, content, specs, …) left that entry
    // stale, so the wizard's post-save refetch re-seeded the form with the
    // pre-save values — "saved, then gone after refresh". Same blunt-but-
    // existing eviction CatalogService.updateProduct uses.
    if (this.catalogCache) {
      await this.catalogCache.onProductWrite(`pim:${type}`);
    }

    // Search index (async queue — never awaits Meili)
    if (this.searchSync) {
      if (type === 'product.deleted' || type === 'product.unpublished') {
        await this.searchSync.publishProductDelete(productId, `pim:${type}`);
      } else {
        await this.searchSync.publishProductUpsert(productId, `pim:${type}`);
      }
    }

    // Storefront ISR: the PDP fetch is tagged `product:{slug}` with a 300s
    // revalidate window; there is no API→storefront tag revalidation for
    // products today (only CMS pages/navigation have it), so live pages
    // refresh within that window.
  }
}
