import { Injectable, OnModuleInit } from '@nestjs/common';
import { MeiliSearch } from 'meilisearch';
import { AppConfigService } from '../../config/config.service';
import { CatalogRepository } from '../catalog/catalog.repository';
import { QueueService } from '../../queue/queue.module';
import { QUEUE_NAMES } from '../../common/constants';

@Injectable()
export class SearchService implements OnModuleInit {
  private client: MeiliSearch;
  private index = 'products';

  constructor(
    private readonly config: AppConfigService,
    private readonly catalog: CatalogRepository,
    private readonly queue: QueueService,
  ) {
    this.client = new MeiliSearch({ host: config.meilisearchHost, apiKey: config.meilisearchApiKey });
  }

  onModuleInit() {
    this.queue.registerWorker(QUEUE_NAMES.SEARCH_SYNC, async (job) => {
      const { productId, action } = job.data as { productId: string; action: string };
      if (action === 'delete') await this.deleteProduct(productId);
      else await this.syncProduct(productId);
    });
  }

  async syncProduct(productId: string) {
    const [product] = await this.catalog.findProduct(productId);
    if (!product) return;
    const variants = await this.catalog.getVariants(productId);
    const images = await this.catalog.getImages(productId);
    await this.client.index(this.index).addDocuments([{
      id: product.id, name: product.name, slug: product.slug, description: product.description,
      basePrice: parseFloat(product.basePrice), isActive: product.isActive, isFeatured: product.isFeatured,
      categoryId: product.categoryId, brandId: product.brandId, variantCount: variants.length,
      imageUrl: images[0]?.url ?? null,
    }], { primaryKey: 'id' });
  }

  async deleteProduct(productId: string) {
    await this.client.index(this.index).deleteDocument(productId);
  }

  async search(q: string, filters?: { categoryId?: string; minPrice?: number; maxPrice?: number }, limit = 20, offset = 0) {
    const filterParts: string[] = ['isActive = true'];
    if (filters?.categoryId) filterParts.push(`categoryId = "${filters.categoryId}"`);
    if (filters?.minPrice !== undefined) filterParts.push(`basePrice >= ${filters.minPrice}`);
    if (filters?.maxPrice !== undefined) filterParts.push(`basePrice <= ${filters.maxPrice}`);
    const result = await this.client.index(this.index).search(q, { filter: filterParts.join(' AND '), limit, offset });
    return { hits: result.hits, total: result.estimatedTotalHits ?? result.hits.length, query: q };
  }

  async reindexAll() {
    const { data } = await (async () => {
      const items = await this.catalog.listProducts({ limit: 1000, offset: 0 });
      return { data: items };
    })();
    for (const p of data) await this.syncProduct(p.id);
    return { indexed: data.length };
  }
}
