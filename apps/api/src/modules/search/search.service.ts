import { Injectable, OnModuleInit } from '@nestjs/common';
import { MeiliSearch } from 'meilisearch';
import { sql } from 'drizzle-orm';
import { Inject } from '@nestjs/common';
import { createDatabase, searchAnalyticsDaily } from '@repo/database';
import { AppConfigService } from '../../config/config.service';
import { CatalogRepository } from '../catalog/catalog.repository';
import { DiscoveryRepository } from '../discovery/discovery.repository';
import { QueueService } from '../../queue/queue.module';
import { QUEUE_NAMES, DRIZZLE } from '../../common/constants';

@Injectable()
export class SearchService implements OnModuleInit {
  private client: MeiliSearch;
  private index = 'products';

  constructor(
    private readonly config: AppConfigService,
    private readonly catalog: CatalogRepository,
    private readonly discovery: DiscoveryRepository,
    private readonly queue: QueueService,
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
  ) {
    this.client = new MeiliSearch({ host: config.meilisearchHost, apiKey: config.meilisearchApiKey });
  }

  private get db() { return this.drizzle.db; }

  async onModuleInit() {
    try {
      await this.client.index(this.index).updateFilterableAttributes([
        'isActive',
        'categoryId',
        'brandId',
        'basePrice',
        'ageMin',
        'ageMax',
        'brandSlug',
        'categorySlug',
        'dimensionSlugs',
      ]);
    } catch {
      // Meilisearch may be unavailable in dev
    }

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
    const dimensions = await this.discovery.listDimensionSlugsForProduct(productId);
    const dimensionSlugs = dimensions.map((d) => `${d.type}:${d.slug}`);
    const brandList = product.brandId ? await this.catalog.findBrand(product.brandId) : [];
    const categoryList = await this.catalog.findCategory(product.categoryId);

    await this.client.index(this.index).addDocuments([{
      id: product.id,
      name: product.name,
      slug: product.slug,
      description: product.description,
      basePrice: parseFloat(product.basePrice),
      isActive: product.isActive,
      isFeatured: product.isFeatured,
      categoryId: product.categoryId,
      brandId: product.brandId,
      ageMin: product.ageMin,
      ageMax: product.ageMax,
      brandSlug: brandList[0]?.slug ?? null,
      categorySlug: categoryList[0]?.slug ?? null,
      dimensionSlugs,
      variantCount: variants.length,
      imageUrl: images[0]?.url ?? null,
    }], { primaryKey: 'id' });
  }

  async deleteProduct(productId: string) {
    await this.client.index(this.index).deleteDocument(productId);
  }

  private async logSearch(query: string, total: number) {
    const today = new Date().toISOString().slice(0, 10);
    const normalized = query.trim().toLowerCase().slice(0, 255);
    if (!normalized) return;
    await this.db
      .insert(searchAnalyticsDaily)
      .values({
        date: today,
        query: normalized,
        searchCount: 1,
        zeroResultCount: total === 0 ? 1 : 0,
      })
      .onConflictDoUpdate({
        target: [searchAnalyticsDaily.date, searchAnalyticsDaily.query],
        set: {
          searchCount: sql`${searchAnalyticsDaily.searchCount} + 1`,
          zeroResultCount: sql`${searchAnalyticsDaily.zeroResultCount} + ${total === 0 ? 1 : 0}`,
          updatedAt: new Date(),
        },
      });
  }

  async search(q: string, filters?: { categoryId?: string; minPrice?: number; maxPrice?: number }, limit = 20, offset = 0) {
    const query = q?.trim() ?? '';
    if (!query) {
      return {
        products: [],
        categories: [],
        brands: [],
        suggestions: [],
        trending: await this.getTrendingQueries(),
        query,
        total: 0,
      };
    }

    const filterParts: string[] = ['isActive = true'];
    if (filters?.categoryId) filterParts.push(`categoryId = "${filters.categoryId}"`);
    if (filters?.minPrice !== undefined) filterParts.push(`basePrice >= ${filters.minPrice}`);
    if (filters?.maxPrice !== undefined) filterParts.push(`basePrice <= ${filters.maxPrice}`);

    let hits: Array<{ id: string }> = [];
    let total = 0;
    try {
      const result = await this.client.index(this.index).search(query, {
        filter: filterParts.join(' AND '),
        limit,
        offset,
      });
      hits = result.hits as Array<{ id: string }>;
      total = result.estimatedTotalHits ?? hits.length;
    } catch {
      const rows = await this.catalog.listProducts({ q: query, limit, offset });
      hits = rows.map((r) => ({ id: r.id }));
      const countResult = await this.catalog.countProducts({ q: query });
      total = Number(countResult[0]?.count ?? 0);
    }

    const productRows = hits.length
      ? await this.catalog.listProducts({ productIds: hits.map((h) => h.id), limit: hits.length, offset: 0 })
      : [];
    const products = await this.catalog.mapToProductListItems(productRows);

    const [allCategories, allBrands] = await Promise.all([
      this.catalog.listCategories(),
      this.catalog.listBrands(),
    ]);
    const qLower = query.toLowerCase();
    const categories = allCategories
      .filter((c) => c.name.toLowerCase().includes(qLower))
      .slice(0, 5)
      .map((c) => ({ id: c.id, name: c.name, slug: c.slug, description: c.description, imageUrl: c.imageUrl }));
    const brands = allBrands
      .filter((b) => b.name.toLowerCase().includes(qLower))
      .slice(0, 5)
      .map((b) => ({ id: b.id, name: b.name, slug: b.slug, description: b.description, logoUrl: b.logoUrl }));

    await this.logSearch(query, total);

    return {
      products,
      categories,
      brands,
      suggestions: products.slice(0, 5).map((p) => p.name),
      trending: await this.getTrendingQueries(),
      query,
      total,
    };
  }

  private async getTrendingQueries() {
    const rows = await this.db
      .select({ query: searchAnalyticsDaily.query })
      .from(searchAnalyticsDaily)
      .orderBy(sql`${searchAnalyticsDaily.searchCount} desc`)
      .limit(5);
    return rows.map((r) => r.query);
  }

  async reindexAll() {
    const data = await this.catalog.listProducts({ limit: 1000, offset: 0 });
    for (const p of data) await this.syncProduct(p.id);
    return { indexed: data.length };
  }
}
