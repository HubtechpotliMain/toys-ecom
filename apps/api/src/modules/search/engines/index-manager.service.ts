import { Injectable, Logger } from '@nestjs/common';
import { CatalogRepository } from '../../catalog/catalog.repository';
import { CmsRepository } from '../../cms/cms.repository';
import { DiscoveryRepository } from '../../discovery/discovery.repository';
import { PimRepository } from '../../pim/pim.repository';
import { SEARCH_INDEXES } from '../search.constants';
import { SearchRepository } from '../search.repository';
import { SearchGatewayService } from './search-gateway.service';

@Injectable()
export class IndexManagerService {
  private readonly logger = new Logger(IndexManagerService.name);

  constructor(
    private readonly gateway: SearchGatewayService,
    private readonly catalog: CatalogRepository,
    private readonly cms: CmsRepository,
    private readonly discovery: DiscoveryRepository,
    private readonly repo: SearchRepository,
    private readonly pimRepo: PimRepository,
  ) {}

  async syncProduct(productId: string) {
    const [product] = await this.catalog.findProduct(productId);
    if (!product || !product.isActive) {
      await this.gateway.deleteDocument(SEARCH_INDEXES.products, productId);
      return;
    }

    const [variants, images, dimensions, brandList, categoryList, searchMeta] = await Promise.all([
      this.catalog.getVariants(productId),
      this.catalog.getImages(productId),
      this.discovery.listDimensionSlugsForProduct(productId),
      product.brandId ? this.catalog.findBrand(product.brandId) : Promise.resolve([]),
      this.catalog.findCategory(product.categoryId),
      this.pimRepo.getSearchMeta(productId),
    ]);

    const brand = brandList[0];
    const category = categoryList[0];
    const compareAt = product.compareAtPrice ? parseFloat(product.compareAtPrice) : null;
    const basePrice = parseFloat(product.basePrice);

    await this.gateway.addDocuments(SEARCH_INDEXES.products, [{
      id: product.id,
      name: product.name,
      slug: product.slug,
      description: product.description,
      shortDescription: product.shortDescription,
      basePrice,
      compareAtPrice: compareAt,
      hasDiscount: compareAt != null && compareAt > basePrice,
      isActive: product.isActive,
      isFeatured: product.isFeatured,
      inStock: product.isActive,
      categoryId: product.categoryId,
      brandId: product.brandId,
      categoryName: category?.name ?? null,
      brandName: brand?.name ?? null,
      ageMin: product.ageMin,
      ageMax: product.ageMax,
      brandSlug: brand?.slug ?? null,
      categorySlug: category?.slug ?? null,
      dimensionSlugs: dimensions.map((d) => `${d.type}:${d.slug}`),
      variantCount: variants.length,
      imageUrl: images[0]?.url ?? null,
      averageRating: product.averageRating ? parseFloat(product.averageRating) : 0,
      reviewCount: product.reviewCount ?? 0,
      popularityScore: product.popularityScore ? parseFloat(product.popularityScore) : 0,
      trendingScore: product.trendingScore ? parseFloat(product.trendingScore) : 0,
      publishedAt: product.publishedAt ? new Date(product.publishedAt).getTime() : null,
      keywords: searchMeta?.keywords ?? [],
      synonyms: searchMeta?.synonyms ?? [],
      hiddenKeywords: searchMeta?.hiddenKeywords ?? [],
      boost: searchMeta?.boost ?? 0,
    }]);
  }

  async deleteProduct(productId: string) {
    await this.gateway.deleteDocument(SEARCH_INDEXES.products, productId);
  }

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

  async reindexAll() {
    const [job] = await this.repo.createIndexJob({ indexName: 'all', status: 'running', startedAt: new Date() });
    if (!job) throw new Error('Failed to create index job');
    let total = 0;

    try {
      await this.gateway.configureAllIndexes();

      // Products — paginate through all active products
      let offset = 0;
      const batchSize = 200;
      while (true) {
        const batch = await this.catalog.listProducts({ limit: batchSize, offset });
        if (!batch.length) break;
        for (const p of batch) await this.syncProduct(p.id);
        total += batch.length;
        if (batch.length < batchSize) break;
        offset += batchSize;
        if (offset >= 10000) break; // safety cap
      }

      const [cats, brands, collections, blogs] = await Promise.all([
        this.syncCategories(),
        this.syncBrands(),
        this.syncCollections(),
        this.syncBlogs(),
      ]);

      total += cats + brands + collections + blogs;

      await this.repo.updateIndexJob(job.id, {
        status: 'completed',
        documentsCount: total,
        completedAt: new Date(),
      });

      return { indexed: total, categories: cats, brands, collections, blogs };
    } catch (err) {
      await this.repo.updateIndexJob(job.id, {
        status: 'failed',
        errorMessage: String(err),
        completedAt: new Date(),
      });
      throw err;
    }
  }

  async reindexIndex(indexName: string) {
    const [job] = await this.repo.createIndexJob({ indexName, status: 'running', startedAt: new Date() });
    if (!job) throw new Error('Failed to create index job');
    try {
      let count = 0;
      switch (indexName) {
        case SEARCH_INDEXES.products: {
          let offset = 0;
          while (true) {
            const batch = await this.catalog.listProducts({ limit: 200, offset });
            if (!batch.length) break;
            for (const p of batch) await this.syncProduct(p.id);
            count += batch.length;
            if (batch.length < 200) break;
            offset += 200;
          }
          break;
        }
        case SEARCH_INDEXES.categories:
          count = await this.syncCategories();
          break;
        case SEARCH_INDEXES.brands:
          count = await this.syncBrands();
          break;
        case SEARCH_INDEXES.collections:
          count = await this.syncCollections();
          break;
        case SEARCH_INDEXES.blogs:
          count = await this.syncBlogs();
          break;
        default:
          throw new Error(`Unknown index: ${indexName}`);
      }
      await this.repo.updateIndexJob(job.id, { status: 'completed', documentsCount: count, completedAt: new Date() });
      return { indexed: count };
    } catch (err) {
      await this.repo.updateIndexJob(job.id, { status: 'failed', errorMessage: String(err), completedAt: new Date() });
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
