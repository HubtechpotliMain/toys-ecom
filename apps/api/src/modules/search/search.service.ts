import { Injectable, Logger, OnModuleInit, Optional, Inject, forwardRef } from '@nestjs/common';
import { softModuleInit } from '../../common/utils/soft-module-init';
import { CatalogRepository } from '../catalog/catalog.repository';
import { SEARCH_INDEXES, SearchFilters, SORT_TO_MEILI, type SearchIndexName } from './search.constants';
import { SearchGatewayService } from './engines/search-gateway.service';
import { IndexManagerService } from './engines/index-manager.service';
import { SearchAnalyticsService } from './engines/search-analytics.service';
import { SearchCacheService } from './engines/search-cache.service';
import { RankingEngineService } from './engines/ranking-engine.service';
import { SynonymEngineService } from './engines/synonym-engine.service';
import { CxEventPublisher } from '../cx/events/cx-event.publisher';
import { MetricsEngineService } from '../performance/engines/metrics-engine.service';

@Injectable()
export class SearchService implements OnModuleInit {
  private readonly logger = new Logger(SearchService.name);

  constructor(
    private readonly gateway: SearchGatewayService,
    private readonly indexManager: IndexManagerService,
    private readonly analytics: SearchAnalyticsService,
    private readonly cache: SearchCacheService,
    private readonly ranking: RankingEngineService,
    private readonly synonyms: SynonymEngineService,
    private readonly catalog: CatalogRepository,
    @Optional() @Inject(forwardRef(() => CxEventPublisher))
    private readonly cxEvents?: CxEventPublisher,
    @Optional() private readonly perfMetrics?: MetricsEngineService,
  ) {}

  async onModuleInit() {
    await softModuleInit(this.logger, 'SearchService', async () => {
      if (!this.gateway.enabled) return;
      await this.gateway.configureAllIndexes();
      await this.synonyms.seedDefaults();
    });
  }

  private buildFilter(filters?: SearchFilters): string {
    const parts: string[] = ['isActive = true'];
    if (filters?.categoryId) parts.push(`categoryId = "${filters.categoryId}"`);
    if (filters?.brandId) parts.push(`brandId = "${filters.brandId}"`);
    // Slug form for the storefront's shared filter UI (brand=<slug>, same
    // param category/products already use). Validated against the slug
    // shape before interpolating into the Meili filter expression.
    if (filters?.brandSlug && /^[a-z0-9-]+$/.test(filters.brandSlug)) {
      parts.push(`brandSlug = "${filters.brandSlug}"`);
    }
    if (filters?.minPrice !== undefined) parts.push(`basePrice >= ${filters.minPrice}`);
    if (filters?.maxPrice !== undefined) parts.push(`basePrice <= ${filters.maxPrice}`);
    const ageRange: string[] = [];
    if (filters?.ageMin !== undefined) ageRange.push(`ageMax >= ${filters.ageMin}`);
    if (filters?.ageMax !== undefined) ageRange.push(`ageMin <= ${filters.ageMax}`);
    if (filters?.ageSlug && /^[a-z0-9-]+$/.test(filters.ageSlug)) {
      // Curated membership wins; the numeric range only covers products with
      // no curated age (mirrors CatalogRepository.ageBandCond).
      const member = `dimensionSlugs = "age:${filters.ageSlug}"`;
      parts.push(ageRange.length ? `(${member} OR (${ageRange.join(' AND ')}))` : member);
    } else {
      parts.push(...ageRange);
    }
    if (filters?.inStock === true) parts.push('inStock = true');
    if (filters?.minRating !== undefined) parts.push(`averageRating >= ${filters.minRating}`);
    if (filters?.isFeatured) parts.push('isFeatured = true');
    return parts.join(' AND ');
  }

  async search(
    q: string,
    filters?: SearchFilters,
    limit = 20,
    offset = 0,
    opts?: { userId?: string; sessionId?: string; source?: string; guestId?: string },
  ) {
    const started = Date.now();
    const query = q?.trim() ?? '';

    if (!query) {
      const trending = await this.analytics.getTrending(5);
      return {
        products: [],
        categories: [],
        brands: [],
        collections: [],
        blogs: [],
        suggestions: [],
        trending: trending.map((t) => t.query),
        query,
        total: 0,
        latencyMs: 0,
      };
    }

    const cacheKey = this.cache.buildCacheKey(
      query,
      { ...(filters ?? {}) } as Record<string, unknown>,
      limit,
      offset,
    );
    type SearchResult = {
      products: unknown[];
      categories: unknown[];
      brands: unknown[];
      collections: unknown[];
      blogs: unknown[];
      suggestions: string[];
      trending: string[];
      query: string;
      total: number;
      latencyMs: number;
      [key: string]: unknown;
    };
    const cached = await this.cache.get<SearchResult>(`results`, cacheKey);
    if (cached) {
      this.perfMetrics?.recordLatency('search_latency', cached.latencyMs ?? 0);
      return cached;
    }

    const sort = filters?.sort && filters.sort !== 'relevance' ? SORT_TO_MEILI[filters.sort] : undefined;
    if (filters?.ageSlug && filters.ageMin === undefined && filters.ageMax === undefined) {
      // Same resolution as CatalogService.resolveAgeBand: months from the dimension metadata.
      const [dim] = await this.catalog.findAgeDimension(filters.ageSlug);
      const meta = (dim?.metadata ?? null) as Record<string, unknown> | null;
      if (meta && typeof meta.ageMin === 'number' && typeof meta.ageMax === 'number') {
        filters = { ...filters, ageMin: meta.ageMin, ageMax: meta.ageMax };
      }
    }
    const filter = this.buildFilter(filters);

    let productIds: string[] = [];
    let total = 0;
    let processingTimeMs = 0;
    let facetDistribution: Record<string, Record<string, number>> = {};

    try {
      const result = await this.gateway.search(SEARCH_INDEXES.products, query, {
        filter,
        limit,
        offset,
        sort,
        attributesToHighlight: ['name', 'description'],
        facets: ['categoryId', 'brandId', 'basePrice'],
      });
      productIds = result.hits.map((h) => h.id);
      total = result.total;
      processingTimeMs = result.processingTimeMs;
      facetDistribution = result.facetDistribution ?? {};
    } catch {
      // DB fallback when Meilisearch is unreachable — only reaches here in a
      // degraded state, but filters must still behave the same as the
      // primary path. brandSlug has no direct DB-fallback equivalent (this
      // repository filters by brandId only), so resolve it the same way
      // CatalogService.listProducts already does for category/products pages.
      let fallbackBrandId = filters?.brandId;
      if (!fallbackBrandId && filters?.brandSlug) {
        const [brand] = await this.catalog.findBrandBySlug(filters.brandSlug);
        fallbackBrandId = brand?.id;
      }
      const rows = await this.catalog.listProducts({
        q: query,
        limit,
        offset,
        categoryId: filters?.categoryId,
        brandId: fallbackBrandId,
        minPrice: filters?.minPrice,
        maxPrice: filters?.maxPrice,
        inStockOnly: filters?.inStock === true,
      });
      productIds = rows.map((r) => r.id);
      const countResult = await this.catalog.countProducts({
        q: query,
        categoryId: filters?.categoryId,
        brandId: fallbackBrandId,
        minPrice: filters?.minPrice,
        maxPrice: filters?.maxPrice,
        inStockOnly: filters?.inStock === true,
      });
      total = Number(countResult[0]?.count ?? 0);
    }

    // Apply ranking rules (pin/hide/boost)
    const rules = await this.ranking.listRules();
    productIds = this.ranking.applyRules(query, productIds, rules);

    // The id lookup returns rows in the catalogue's default order; put them
    // back in the engine's ranked order (relevance, then pin/hide/boost rules).
    const rank = new Map(productIds.map((id, i) => [id, i]));
    const productRows = productIds.length
      ? (await this.catalog.listProducts({ productIds, limit: productIds.length, offset: 0 })).sort(
          (a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity),
        )
      : [];
    const products = await this.catalog.mapToSearchViews(productRows);

    // Multi-index entity search (categories, brands, collections, blogs)
    const qLower = query.toLowerCase();
    // trending was a second, sequential round-trip after the analytics write
    // below; it shares no data with any of this, so it belongs in this batch.
    const [meiliCategories, meiliBrands, meiliCollections, meiliBlogs, trending] =
      await Promise.all([
        this.searchIndexSafe(SEARCH_INDEXES.categories, query, 5).catch(() => []),
        this.searchIndexSafe(SEARCH_INDEXES.brands, query, 5).catch(() => []),
        this.searchIndexSafe(SEARCH_INDEXES.collections, query, 5).catch(() => []),
        this.searchIndexSafe(SEARCH_INDEXES.blogs, query, 3).catch(() => []),
        this.analytics.getTrending(5),
      ]);

    // These two read entire tables and are only ever used as a fallback for a
    // Meilisearch index that returned nothing — but they used to sit
    // unconditionally in the batch above, so every search paid for both.
    const [allCategories, allBrands] = await Promise.all([
      meiliCategories.length > 0 ? Promise.resolve([]) : this.catalog.listCategories(),
      meiliBrands.length > 0
        ? Promise.resolve([])
        : this.catalog.listBrands().catch((err) => {
            console.error('[search] listBrands failed', err);
            return [];
          }),
    ]);

    const categories =
      meiliCategories.length > 0
        ? meiliCategories
        : allCategories
            .filter((c) => c.name.toLowerCase().includes(qLower))
            .slice(0, 5)
            .map((c) => ({ id: c.id, name: c.name, slug: c.slug, description: c.description, imageUrl: c.imageUrl }));

    const brands =
      meiliBrands.length > 0
        ? meiliBrands
        : allBrands
            .filter((b) => b.name.toLowerCase().includes(qLower))
            .slice(0, 5)
            .map((b) => ({ id: b.id, name: b.name, slug: b.slug, description: b.description, logoUrl: b.logoUrl }));

    const collections = meiliCollections.map((c) => ({
      id: c.id as string,
      name: c.name as string,
      slug: c.slug as string,
      description: (c.description as string) ?? null,
    }));

    const blogs = meiliBlogs.map((b) => ({
      id: b.id as string,
      title: b.title as string,
      slug: b.slug as string,
      excerpt: (b.excerpt as string) ?? null,
      coverImageUrl: (b.coverImageUrl as string) ?? null,
    }));

    const latencyMs = Date.now() - started;
    this.perfMetrics?.recordLatency('search_latency', latencyMs);

    // Two writes that the shopper's results do not depend on. Awaiting them
    // put both on the critical path of every search.
    void this.analytics
      .trackSearch({
        query,
        resultCount: total,
        latencyMs,
        filters: { ...(filters ?? {}) } as Record<string, unknown>,
        userId: opts?.userId,
        sessionId: opts?.sessionId,
        source: opts?.source,
      })
      .catch(() => null);

    this.cxEvents?.emit({
      eventType: 'search.performed',
      userId: opts?.userId,
      guestId: opts?.guestId,
      sessionId: opts?.sessionId,
      brandId: filters?.brandId,
      payload: { query, resultCount: total, filters: filters ?? {} },
    });

    const response = {
      products,
      categories,
      brands,
      collections,
      blogs,
      suggestions: products.slice(0, 5).map((p) => p.name),
      trending: trending.map((t) => t.query),
      query,
      total,
      latencyMs,
      processingTimeMs,
      facetDistribution,
    };

    await this.cache.set('results', cacheKey, response);
    return response;
  }

  private async searchIndexSafe(indexName: SearchIndexName, query: string, limit: number) {
    const result = await this.gateway.search(indexName, query, { limit });
    return result.hits;
  }

  async suggestions(q: string, limit = 8) {
    const query = q?.trim() ?? '';
    if (query.length < 2) {
      const trending = await this.analytics.getTrending(limit);
      return { suggestions: [], trending: trending.map((t) => t.query) };
    }

    const cached = await this.cache.get<{ suggestions: unknown[]; trending: string[] }>(
      'suggestions',
      query,
    );
    if (cached) return cached;

    const [productResult, categoryResult, brandResult, trending] = await Promise.all([
      this.gateway.search(SEARCH_INDEXES.products, query, { limit: 5, filter: 'isActive = true' }).catch(() => ({ hits: [] })),
      this.gateway.search(SEARCH_INDEXES.categories, query, { limit: 3 }).catch(() => ({ hits: [] })),
      this.gateway.search(SEARCH_INDEXES.brands, query, { limit: 3 }).catch(() => ({ hits: [] })),
      this.analytics.getTrending(5),
    ]);

    const suggestions = [
      ...productResult.hits.map((h) => ({ type: 'product', id: h.id, label: (h as { name?: string }).name ?? '', slug: (h as { slug?: string }).slug })),
      ...categoryResult.hits.map((h) => ({ type: 'category', id: h.id, label: (h as { name?: string }).name ?? '', slug: (h as { slug?: string }).slug })),
      ...brandResult.hits.map((h) => ({ type: 'brand', id: h.id, label: (h as { name?: string }).name ?? '', slug: (h as { slug?: string }).slug })),
    ].slice(0, limit);

    const result = { suggestions, trending: trending.map((t) => t.query) };
    await this.cache.set('suggestions', query, result, 60);
    return result;
  }

  getTrending(limit = 10) {
    return this.analytics.getTrending(limit);
  }

  trackClick(query: string) {
    return this.analytics.trackClick(query);
  }

  getAnalyticsDashboard() {
    return this.analytics.getDashboard();
  }

  // ─── Index management (delegates) ────────────────────────────────────────────

  private async bumpSearchCache(source: string) {
    await this.cache.invalidateAllSearch(source);
  }

  async syncProduct(productId: string) {
    const result = await this.indexManager.syncProduct(productId);
    await this.bumpSearchCache('sync_product');
    return result;
  }

  async deleteProduct(productId: string) {
    const result = await this.indexManager.deleteProduct(productId);
    await this.bumpSearchCache('delete_product_index');
    return result;
  }

  async reindexAll() {
    const result = await this.indexManager.reindexAll();
    await this.bumpSearchCache('reindex_all');
    return result;
  }

  async reindexIndex(indexName: string) {
    const result = await this.indexManager.reindexIndex(indexName);
    await this.bumpSearchCache(`reindex_${indexName}`);
    return result;
  }

  getIndexStatus() {
    return this.indexManager.getIndexStatus();
  }

  listIndexJobs() {
    return this.indexManager.listJobs();
  }

  getHealth() {
    return this.gateway.healthCheck();
  }

  // ─── Synonyms & rules (delegates) ──────────────────────────────────────────

  listSynonyms() { return this.synonyms.listSynonyms(); }
  async upsertSynonym(term: string, synonyms: string[]) {
    const result = await this.synonyms.upsertSynonym(term, synonyms);
    await this.bumpSearchCache('upsert_synonym');
    return result;
  }
  async deleteSynonym(id: string) {
    const result = await this.synonyms.deleteSynonym(id);
    await this.bumpSearchCache('delete_synonym');
    return result;
  }
  listStopWords() { return this.synonyms.listStopWords(); }
  async addStopWord(word: string) {
    const result = await this.synonyms.addStopWord(word);
    await this.bumpSearchCache('add_stop_word');
    return result;
  }
  async deleteStopWord(id: string) {
    const result = await this.synonyms.deleteStopWord(id);
    await this.bumpSearchCache('delete_stop_word');
    return result;
  }
  listRules() { return this.ranking.listRules(); }
  async createRule(data: Record<string, unknown>) {
    const result = await this.ranking.createRule(data);
    await this.bumpSearchCache('create_rank_rule');
    return result;
  }
  async updateRule(id: string, data: Record<string, unknown>) {
    const result = await this.ranking.updateRule(id, data);
    await this.bumpSearchCache('update_rank_rule');
    return result;
  }
  async deleteRule(id: string) {
    const result = await this.ranking.deleteRule(id);
    await this.bumpSearchCache('delete_rank_rule');
    return result;
  }
}
