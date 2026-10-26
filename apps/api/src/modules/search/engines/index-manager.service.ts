import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { CatalogRepository } from '../../catalog/catalog.repository';
import { CmsRepository } from '../../cms/cms.repository';
import { RedisService } from '../../../redis/redis.module';
import { LOGICAL_INDEX_NAMES, SEARCH_INDEXES, type LogicalIndex } from '../search.constants';
import { SearchRepository } from '../search.repository';
import { ProductDocumentBuilder } from '../indexing/product-document.builder';
import { SearchGatewayService } from './search-gateway.service';
import { SynonymEngineService } from './synonym-engine.service';

/** Documents per Meilisearch batch and per Postgres build query. */
const BATCH_SIZE = 500;
/** The side index a full rebuild fills before it is swapped live. */
const REBUILD_INDEX = `${SEARCH_INDEXES.products}__rebuild`;
/** Rebuild lock — long enough for a 5k-product rebuild, short enough to self-heal after a crash. */
const REBUILD_LOCK_KEY = 'search:lock:rebuild-products';
const REBUILD_LOCK_TTL_S = 15 * 60;

export interface ProductRebuildResult {
  indexed: number;
  expected: number;
  swapped: boolean;
  durationMs: number;
}

@Injectable()
export class IndexManagerService {
  private readonly logger = new Logger(IndexManagerService.name);

  constructor(
    private readonly gateway: SearchGatewayService,
    private readonly catalog: CatalogRepository,
    private readonly cms: CmsRepository,
    private readonly repo: SearchRepository,
    private readonly builder: ProductDocumentBuilder,
    private readonly synonyms: SynonymEngineService,
    private readonly redis: RedisService,
  ) {
    let cached: { n: number; at: number } | null = null;
    this.gateway.setExpectedDocumentsProvider(async () => {
      if (cached && Date.now() - cached.at < 5 * 60_000) return cached.n;
      cached = { n: await this.builder.countVisible(), at: Date.now() };
      return cached.n;
    });
  }

  // ─── Products ──────────────────────────────────────────────────────────────

  /**
   * Upsert visible products and delete everything else in `ids` (unpublished,
   * soft-deleted, missing). Used by the live sync worker for every product
   * write: price, stock, publish state, category or brand changes all arrive
   * here as an upsert of the product id.
   */
  async syncProducts(ids: string[]) {
    if (!ids.length) return { upserted: 0, removed: 0 };
    const { documents, hidden } = await this.builder.build(ids);
    await this.gateway.addDocuments(SEARCH_INDEXES.products, documents);
    await this.gateway.deleteDocuments(SEARCH_INDEXES.products, hidden);
    return { upserted: documents.length, removed: hidden.length };
  }

  async syncProduct(productId: string) {
    return this.syncProducts([productId]);
  }

  /** Re-sync every product under a category or brand, in build-sized batches. */
  async syncProductsOf(by: { categoryId?: string; brandId?: string }) {
    const ids = await this.builder.listIdsFor(by);
    let upserted = 0;
    for (let i = 0; i < ids.length; i += BATCH_SIZE) {
      upserted += (await this.syncProducts(ids.slice(i, i + BATCH_SIZE))).upserted;
    }
    return { upserted };
  }

  async deleteProduct(productId: string) {
    await this.gateway.deleteDocument(SEARCH_INDEXES.products, productId);
  }

  /** Product search settings: static config plus curated/admin synonyms and stop words. */
  async productSettings() {
    return this.gateway.settingsFor(SEARCH_INDEXES.products, await this.synonyms.productSettingsExtra());
  }

  /**
   * Zero-downtime full rebuild of the products index.
   *
   * Builds a complete replacement in a side index, checks it holds every
   * visible product, then swaps it in atomically. The live index keeps
   * answering throughout and is only replaced by one known to be whole; a
   * failure at any step leaves it untouched. This replaced a loop that
   * re-indexed into the live index one product at a time (six queries each)
   * and could never remove a product that had been deleted while Meili was
   * unreachable.
   */
  async rebuildProducts(): Promise<ProductRebuildResult> {
    const started = Date.now();
    const lock = await this.redis.incr(REBUILD_LOCK_KEY, REBUILD_LOCK_TTL_S).catch(() => 1);
    if (lock !== 1) throw new Error('A products rebuild is already running');
    try {
      await this.gateway.deleteIndexIfExists(REBUILD_INDEX);
      await this.gateway.createIndex(REBUILD_INDEX);
      await this.gateway.applySettings(REBUILD_INDEX, await this.productSettings());

      const expected = await this.builder.countVisible();
      let indexed = 0;
      let cursor: string | null = null;
      for (;;) {
        const ids = await this.builder.listVisibleIds(cursor, BATCH_SIZE);
        if (!ids.length) break;
        const { documents } = await this.builder.build(ids);
        await this.gateway.addDocuments(REBUILD_INDEX, documents, { wait: true });
        indexed += documents.length;
        cursor = ids[ids.length - 1]!;
        if (ids.length < BATCH_SIZE) break;
      }

      // Products published or unpublished during the build can move the count
      // by a few; anything bigger means the build missed something.
      const tolerance = Math.max(5, Math.ceil(expected * 0.01));
      if (Math.abs(indexed - expected) > tolerance) {
        throw new Error(`Rebuild produced ${indexed} documents, expected ~${expected}; live index left in place`);
      }
      if (!(await this.gateway.indexExists(SEARCH_INDEXES.products))) {
        await this.gateway.createIndex(SEARCH_INDEXES.products);
      }
      await this.gateway.swapIndexes(SEARCH_INDEXES.products, REBUILD_INDEX);
      await this.gateway.deleteIndexIfExists(REBUILD_INDEX);
      const durationMs = Date.now() - started;
      this.logger.log(`Products index rebuilt: ${indexed}/${expected} documents in ${durationMs}ms`);
      return { indexed, expected, swapped: true, durationMs };
    } finally {
      await this.redis.del(REBUILD_LOCK_KEY).catch(() => undefined);
    }
  }

  /**
   * First boot against an empty engine: build the index once, in the
   * background, so search switches from the Postgres fallback to Meilisearch
   * without anyone having to remember to press "reindex".
   */
  async bootstrapIfEmpty(): Promise<boolean> {
    if (!this.gateway.enabled) return false;
    if (await this.gateway.isReady(true)) return false;
    if (this.gateway.circuitOpen) return false;
    // Do not start a rebuild against an engine that is not even answering;
    // the periodic reconciliation will build the index once it is back.
    if (!(await this.gateway.healthCheck()).ok) return false;
    const [job] = await this.repo.createIndexJob({ indexName: 'products:bootstrap', status: 'running', startedAt: new Date() });
    try {
      const result = await this.rebuildProducts();
      await Promise.allSettled([this.syncCategories(), this.syncBrands(), this.syncCollections(), this.syncBlogs()]);
      if (job) await this.repo.updateIndexJob(job.id, { status: 'completed', documentsCount: result.indexed, completedAt: new Date() });
      this.gateway.markNotReady();
      return true;
    } catch (err) {
      if (job) {
        await this.repo
          .updateIndexJob(job.id, { status: 'failed', errorMessage: String(err).slice(0, 500), completedAt: new Date() })
          .catch(() => undefined);
      }
      throw err;
    }
  }

  /** After a successful full rebuild, per-row jobs queued before it started are redundant. */
  async supersedeStaleSyncJobs(before: Date) {
    await this.repo.supersedePendingSyncJobs(before).catch((err) => {
      this.logger.warn(`Could not supersede stale search sync jobs: ${String(err)}`);
    });
  }

  // ─── Taxonomy, collections, blogs ──────────────────────────────────────────

  async syncCategory(categoryId: string) {
    const [category] = await this.catalog.findCategory(categoryId);
    if (!category || !category.isActive) {
      await this.gateway.deleteDocument(SEARCH_INDEXES.categories, categoryId);
      return;
    }

    await this.gateway.addDocuments(SEARCH_INDEXES.categories, [{
      id: category.id,
      name: category.name,
      slug: category.slug,
      description: category.description,
      imageUrl: category.imageUrl,
      isActive: category.isActive,
      isFeatured: category.isFeatured,
      sortOrder: category.sortOrder,
    }]);
  }

  async syncBrand(brandId: string) {
    const [brand] = await this.catalog.findBrand(brandId);
    if (!brand || !brand.isActive) {
      await this.gateway.deleteDocument(SEARCH_INDEXES.brands, brandId);
      return;
    }

    await this.gateway.addDocuments(SEARCH_INDEXES.brands, [{
      id: brand.id,
      name: brand.name,
      slug: brand.slug,
      description: brand.description,
      logoUrl: brand.logoUrl,
      isActive: brand.isActive,
    }]);
  }

  async syncCollection(collectionId: string) {
    const [collection] = await this.catalog.findCollectionById(collectionId);
    if (!collection) {
      await this.gateway.deleteDocument(SEARCH_INDEXES.collections, collectionId);
      return;
    }

    await this.gateway.addDocuments(SEARCH_INDEXES.collections, [{
      id: collection.id,
      name: collection.name,
      slug: collection.slug,
      description: collection.description ?? null,
      collectionType: collection.collectionType,
      isActive: true,
    }]);
  }

  async syncBlog(blogId: string) {
    const [blog] = await this.cms.findBlogById(blogId);
    if (!blog || !blog.isPublished) {
      await this.gateway.deleteDocument(SEARCH_INDEXES.blogs, blogId);
      return;
    }

    await this.gateway.addDocuments(SEARCH_INDEXES.blogs, [{
      id: blog.id,
      title: blog.title,
      slug: blog.slug,
      excerpt: blog.excerpt,
      content: blog.content?.slice(0, 2000) ?? '',
      authorName: blog.authorName,
      coverImageUrl: blog.coverImageUrl,
      isPublished: blog.isPublished,
      publishedAt: blog.publishedAt ? new Date(blog.publishedAt).getTime() : null,
    }]);
  }

  async syncCategories() {
    const rows = await this.catalog.listCategories();
    const docs = rows.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      description: c.description,
      imageUrl: c.imageUrl,
      isActive: c.isActive,
      isFeatured: c.isFeatured,
      sortOrder: c.sortOrder,
    }));
    await this.gateway.addDocuments(SEARCH_INDEXES.categories, docs);
    return docs.length;
  }

  async syncBrands() {
    const rows = await this.catalog.listBrands();
    const docs = rows.map((b) => ({
      id: b.id,
      name: b.name,
      slug: b.slug,
      description: b.description,
      logoUrl: b.logoUrl,
      isActive: b.isActive,
    }));
    await this.gateway.addDocuments(SEARCH_INDEXES.brands, docs);
    return docs.length;
  }

  async syncCollections() {
    const rows = await this.catalog.listAllCollections({ limit: 500 });
    const docs = rows.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      description: c.description ?? null,
      collectionType: c.collectionType,
      isActive: true,
    }));
    await this.gateway.addDocuments(SEARCH_INDEXES.collections, docs);
    return docs.length;
  }

  async syncBlogs() {
    const rows = await this.cms.listBlogs(true);
    const docs = rows.map((b) => ({
      id: b.id,
      title: b.title,
      slug: b.slug,
      excerpt: b.excerpt,
      content: b.content?.slice(0, 2000) ?? '',
      authorName: b.authorName,
      coverImageUrl: b.coverImageUrl,
      isPublished: b.isPublished,
      publishedAt: b.publishedAt ? new Date(b.publishedAt).getTime() : null,
    }));
    await this.gateway.addDocuments(SEARCH_INDEXES.blogs, docs);
    return docs.length;
  }

  // ─── Admin-triggered reindex ───────────────────────────────────────────────

  async reindexAll() {
    const [job] = await this.repo.createIndexJob({ indexName: 'all', status: 'running', startedAt: new Date() });
    if (!job) throw new Error('Failed to create index job');

    try {
      await this.gateway.configureAllIndexes(await this.synonyms.productSettingsExtra());
      const products = await this.rebuildProducts();
      const [cats, brands, collections, blogs] = await Promise.all([
        this.syncCategories(),
        this.syncBrands(),
        this.syncCollections(),
        this.syncBlogs(),
      ]);
      const total = products.indexed + cats + brands + collections + blogs;

      await this.repo.updateIndexJob(job.id, {
        status: 'completed',
        documentsCount: total,
        completedAt: new Date(),
      });

      return { indexed: total, products: products.indexed, categories: cats, brands, collections, blogs };
    } catch (err) {
      await this.repo.updateIndexJob(job.id, {
        status: 'failed',
        errorMessage: String(err).slice(0, 500),
        completedAt: new Date(),
      });
      throw err;
    }
  }

  /** `indexName` is the logical name ("products"), as the admin UI sends it. */
  async reindexIndex(indexName: string) {
    if (!(LOGICAL_INDEX_NAMES as readonly string[]).includes(indexName)) {
      throw new BadRequestException(`Unknown index: ${indexName.slice(0, 40)}`);
    }
    const logical = indexName as LogicalIndex;
    const [job] = await this.repo.createIndexJob({ indexName, status: 'running', startedAt: new Date() });
    if (!job) throw new Error('Failed to create index job');
    try {
      let count = 0;
      switch (logical) {
        case 'products':
          count = (await this.rebuildProducts()).indexed;
          break;
        case 'categories':
          count = await this.syncCategories();
          break;
        case 'brands':
          count = await this.syncBrands();
          break;
        case 'collections':
          count = await this.syncCollections();
          break;
        case 'blogs':
          count = await this.syncBlogs();
          break;
      }
      await this.repo.updateIndexJob(job.id, { status: 'completed', documentsCount: count, completedAt: new Date() });
      return { indexed: count };
    } catch (err) {
      await this.repo.updateIndexJob(job.id, { status: 'failed', errorMessage: String(err).slice(0, 500), completedAt: new Date() });
      throw err;
    }
  }

  getIndexStatus() {
    return this.gateway.getAllIndexStats();
  }

  listJobs() {
    return this.repo.listIndexJobs();
  }
}
