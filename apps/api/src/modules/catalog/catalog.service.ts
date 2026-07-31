import { BadRequestException, ConflictException, forwardRef, Inject, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import type { PdpContent, ProductPagePayload } from '@repo/types';
import {
  createBrandSchema,
  createCategorySchema,
  createSubcategorySchema,
  reorderBrandsSchema,
  reorderCategoriesSchema,
  updateBrandSchema,
  updateCategorySchema,
  updateSubcategorySchema,
} from '@repo/types';
import { slugify } from '@repo/utils';
import { CatalogRepository } from './catalog.repository';
import { CatalogCacheService, CACHE_TTL } from './catalog-cache.service';
import { PricingService } from '../pricing/pricing.service';
import { SettingsService } from '../settings/settings.service';
import { ProductAnalyticsService } from '../plm/intelligence/product-analytics.service';
import { SearchSyncPublisherService } from '../search/sync/search-sync-publisher.service';
import { CxEventPublisher } from '../cx/events/cx-event.publisher';

const TRUST_BULLETS = [
  { icon: 'shield-check', title: '100% Genuine Products', description: 'Sourced from authorized brands and distributors' },
  { icon: 'rotate-ccw', title: 'Easy Returns', description: '7-day hassle-free return policy on eligible items' },
  { icon: 'lock', title: 'Secure Payments', description: 'UPI, cards, and wallets protected with encryption' },
  { icon: 'truck', title: 'Fast Delivery', description: 'Pan-India shipping with real-time tracking' },
];

const LEGACY_AGE_SLUGS: Record<string, { ageMin: number; ageMax: number }> = {
  '0-2': { ageMin: 0, ageMax: 24 },
  '3-5': { ageMin: 36, ageMax: 60 },
  '6-8': { ageMin: 72, ageMax: 96 },
  '9-12': { ageMin: 108, ageMax: 144 },
  teen: { ageMin: 156, ageMax: 216 },
  adult: { ageMin: 216, ageMax: 999 },
};

@Injectable()
export class CatalogService {
  private readonly logger = new Logger(CatalogService.name);

  constructor(
    private readonly repo: CatalogRepository,
    private readonly catalogCache: CatalogCacheService,
    @Inject(forwardRef(() => SearchSyncPublisherService))
    private readonly searchSync: SearchSyncPublisherService,
    private readonly pricing: PricingService,
    private readonly settings: SettingsService,
    private readonly analytics: ProductAnalyticsService,
    @Optional() @Inject(forwardRef(() => CxEventPublisher))
    private readonly cxEvents?: CxEventPublisher,
  ) {}

  /** Lightweight existence check — never builds the public PDP (that path mutates views/analytics). */
  async requireProductRow(id: string) {
    const [product] = await this.repo.findProduct(id);
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }

  private softSideEffect(label: string, work: Promise<unknown>) {
    void work.catch((err) => {
      this.logger.warn(
        `[side-effect] ${label} failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    });
  }

  listCategories() {
    return this.catalogCache.getOrSet('categories', CACHE_TTL.LONG, () => this.repo.listCategories());
  }
  listCategoriesWithCounts(limit?: number) { return this.repo.listCategoriesWithCounts(limit); }

  listAdminCategories(filters?: { q?: string; limit?: number; parentId?: string }) {
    return this.repo.listAdminCategories(filters);
  }

  async getAdminCategory(id: string) {
    try {
      const detail = await this.repo.findAdminCategoryDetail(id);
      if (!detail) throw new NotFoundException('Category not found');
      return {
        ...detail,
        productCount: Number(detail.productCount ?? 0),
        subcategories: detail.subcategories ?? [],
      };
    } catch (err) {
      if (err instanceof NotFoundException) throw err;
      // Fallback: basic row without joins if detail query fails
      const [row] = await this.repo.findCategory(id);
      if (!row) throw new NotFoundException('Category not found');
      let subcategories: Awaited<ReturnType<CatalogRepository['listAdminSubcategories']>> = [];
      try {
        subcategories = await this.repo.listAdminSubcategories(id);
      } catch {
        subcategories = [];
      }
      return {
        id: row.id,
        name: row.name,
        slug: row.slug,
        description: row.description,
        imageUrl: row.imageUrl,
        sortOrder: row.sortOrder,
        isActive: row.isActive,
        isFeatured: row.isFeatured ?? false,
        parentId: row.parentId,
        parentName: null,
        metaTitle: row.metaTitle,
        metaDescription: row.metaDescription,
        productCount: 0,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        subcategories,
      };
    }
  }

  private normalizeCategoryPayload(data: Record<string, unknown>) {
    const parsed = createCategorySchema.parse(data);
    const slug = (parsed.slug && String(parsed.slug).trim()) || slugify(parsed.name);
    const parentId =
      parsed.parentId && String(parsed.parentId).trim() ? String(parsed.parentId) : null;
    const imageUrl =
      parsed.imageUrl && String(parsed.imageUrl).trim() ? String(parsed.imageUrl) : null;
    return {
      name: parsed.name,
      slug,
      description: parsed.description ?? null,
      imageUrl,
      sortOrder: parsed.sortOrder ?? 0,
      isActive: parsed.isActive ?? true,
      isFeatured: parsed.isFeatured ?? false,
      parentId,
      metaTitle: parsed.metaTitle ?? null,
      metaDescription: parsed.metaDescription ?? null,
    };
  }

  async createCategory(data: Record<string, unknown>) {
    const payload = this.normalizeCategoryPayload(data);
    const [existing] = await this.repo.findCategoryBySlugExcluding(payload.slug);
    if (existing) throw new ConflictException('A category with this slug already exists');
    if (payload.parentId) {
      const [parent] = await this.repo.findCategory(payload.parentId);
      if (!parent) throw new BadRequestException('Parent category not found');
    }
    const [c] = await this.repo.createCategory(payload);
    await this.catalogCache.onTaxonomyWrite('create_category');
    this.softSideEffect('category.create.search', this.searchSync.publishUpsert('category', c!.id));
    return c;
  }

  async updateCategory(id: string, data: Record<string, unknown>) {
    const [current] = await this.repo.findCategory(id);
    if (!current) throw new NotFoundException('Category not found');

    const parsed = updateCategorySchema.parse(data);
    const name = parsed.name ?? current.name;
    const slug =
      parsed.slug !== undefined && String(parsed.slug).trim()
        ? String(parsed.slug).trim()
        : parsed.name
          ? slugify(parsed.name)
          : current.slug;

    const [slugConflict] = await this.repo.findCategoryBySlugExcluding(slug, id);
    if (slugConflict) throw new ConflictException('A category with this slug already exists');

    let parentId = current.parentId;
    if (parsed.parentId !== undefined) {
      parentId =
        parsed.parentId && String(parsed.parentId).trim() ? String(parsed.parentId) : null;
    }
    if (parentId === id) throw new BadRequestException('A category cannot be its own parent');
    if (parentId) {
      const [parent] = await this.repo.findCategory(parentId);
      if (!parent) throw new BadRequestException('Parent category not found');
    }

    const imageUrl =
      parsed.imageUrl !== undefined
        ? parsed.imageUrl && String(parsed.imageUrl).trim()
          ? String(parsed.imageUrl)
          : null
        : undefined;

    const patch: Record<string, unknown> = {
      name,
      slug,
      parentId,
    };
    if (parsed.description !== undefined) patch.description = parsed.description;
    if (imageUrl !== undefined) patch.imageUrl = imageUrl;
    if (parsed.sortOrder !== undefined) patch.sortOrder = parsed.sortOrder;
    if (parsed.isActive !== undefined) patch.isActive = parsed.isActive;
    if (parsed.isFeatured !== undefined) patch.isFeatured = parsed.isFeatured;
    if (parsed.metaTitle !== undefined) patch.metaTitle = parsed.metaTitle;
    if (parsed.metaDescription !== undefined) patch.metaDescription = parsed.metaDescription;

    const [c] = await this.repo.updateCategory(id, patch as never);
    if (!c) throw new NotFoundException('Category not found');
    await this.catalogCache.onTaxonomyWrite('update_category');
    this.softSideEffect('category.update.search', this.searchSync.publishUpsert('category', id));
    return c;
  }

  async deleteCategory(id: string) {
    const [current] = await this.repo.findCategory(id);
    if (!current) throw new NotFoundException('Category not found');
    await this.repo.softDeleteCategory(id);
    await this.catalogCache.onTaxonomyWrite('delete_category');
    this.softSideEffect('category.delete.search', this.searchSync.publishDelete('category', id));
    return { message: 'Deleted' };
  }

  async reorderCategories(body: unknown) {
    const { items } = reorderCategoriesSchema.parse(body);
    await this.repo.reorderCategories(items);
    await this.catalogCache.onTaxonomyWrite('reorder_categories');
    return { message: 'Reordered' };
  }

  async createSubcategory(categoryId: string, data: Record<string, unknown>) {
    const [category] = await this.repo.findCategory(categoryId);
    if (!category) throw new NotFoundException('Category not found');
    const parsed = createSubcategorySchema.parse(data);
    const slug = (parsed.slug && String(parsed.slug).trim()) || slugify(parsed.name);
    const [existing] = await this.repo.findSubcategoryBySlug(categoryId, slug);
    if (existing) throw new ConflictException('A subcategory with this slug already exists');
    const [row] = await this.repo.createSubcategory({
      categoryId,
      name: parsed.name,
      slug,
      description: parsed.description ?? null,
      imageUrl: parsed.imageUrl && String(parsed.imageUrl).trim() ? String(parsed.imageUrl) : null,
      sortOrder: parsed.sortOrder ?? 0,
      isActive: parsed.isActive ?? true,
    });
    await this.catalogCache.onTaxonomyWrite('create_subcategory');
    return row;
  }

  async updateSubcategory(id: string, data: Record<string, unknown>) {
    const [current] = await this.repo.findSubcategory(id);
    if (!current) throw new NotFoundException('Subcategory not found');
    const parsed = updateSubcategorySchema.parse(data);
    const name = parsed.name ?? current.name;
    const slug =
      parsed.slug !== undefined && String(parsed.slug).trim()
        ? String(parsed.slug).trim()
        : parsed.name
          ? slugify(parsed.name)
          : current.slug;
    const [conflict] = await this.repo.findSubcategoryBySlug(current.categoryId, slug, id);
    if (conflict) throw new ConflictException('A subcategory with this slug already exists');
    const [row] = await this.repo.updateSubcategory(id, {
      name,
      slug,
      description: parsed.description !== undefined ? parsed.description : undefined,
      imageUrl:
        parsed.imageUrl !== undefined
          ? parsed.imageUrl && String(parsed.imageUrl).trim()
            ? String(parsed.imageUrl)
            : null
          : undefined,
      sortOrder: parsed.sortOrder,
      isActive: parsed.isActive,
    });
    await this.catalogCache.onTaxonomyWrite('update_subcategory');
    return row;
  }

  async deleteSubcategory(id: string) {
    const [current] = await this.repo.findSubcategory(id);
    if (!current) throw new NotFoundException('Subcategory not found');
    await this.repo.softDeleteSubcategory(id);
    await this.catalogCache.onTaxonomyWrite('delete_subcategory');
    return { message: 'Deleted' };
  }

  listBrands() {
    return this.catalogCache.getOrSet('brands', CACHE_TTL.LONG, () => this.repo.listBrands());
  }

  adminListBrands(q?: string) {
    return this.repo.listBrandsAdmin(q);
  }

  async getBrandAdmin(id: string) {
    const brand = await this.repo.getBrandAdmin(id);
    if (!brand) throw new NotFoundException('Brand not found');
    return brand;
  }

  async createBrand(data: unknown) {
    const parsed = createBrandSchema.parse(data);
    const slug = (parsed.slug && String(parsed.slug).trim()) || slugify(parsed.name);
    try {
      const [b] = await this.repo.createBrand({
        name: parsed.name,
        slug,
        description: parsed.description ?? null,
        logoUrl: parsed.logoUrl ?? null,
        logoDarkUrl: parsed.logoDarkUrl ?? null,
        logoLightUrl: parsed.logoLightUrl ?? null,
        bannerUrl: parsed.bannerUrl ?? null,
        brandColor: parsed.brandColor ?? null,
        categoryBadge: parsed.categoryBadge ?? null,
        isOfficialPartner: parsed.isOfficialPartner ?? false,
        showOnHomepage: parsed.showOnHomepage ?? false,
        websiteUrl: parsed.websiteUrl ?? null,
        sortOrder: parsed.sortOrder ?? 0,
        isActive: parsed.isActive ?? true,
        metaTitle: parsed.metaTitle ?? null,
        metaDescription: parsed.metaDescription ?? null,
      } as never);
      this.softSideEffect('brand.create.cache', this.catalogCache.onBrandOrCollectionWrite('create_brand'));
      this.softSideEffect('brand.create.search', this.searchSync.publishUpsert('brand', b!.id));
      return b;
    } catch (err) {
      if (err instanceof Error && /unique|duplicate/i.test(err.message)) {
        throw new ConflictException('A brand with this slug already exists');
      }
      throw err;
    }
  }

  async updateBrand(id: string, data: unknown) {
    const parsed = updateBrandSchema.parse(data);
    const patch: Record<string, unknown> = { ...parsed };
    if (parsed.slug === undefined && parsed.name) {
      // keep existing slug unless provided
    } else if (parsed.slug !== undefined) {
      patch.slug = parsed.slug || (parsed.name ? slugify(parsed.name) : undefined);
    }
    try {
      const [b] = await this.repo.updateBrand(id, patch as never);
      if (!b) throw new NotFoundException('Brand not found');
      await this.catalogCache.onBrandOrCollectionWrite('update_brand');
      this.softSideEffect('brand.update.search', this.searchSync.publishUpsert('brand', id));
      return b;
    } catch (err) {
      if (err instanceof NotFoundException) throw err;
      if (err instanceof Error && /unique|duplicate/i.test(err.message)) {
        throw new ConflictException('A brand with this slug already exists');
      }
      throw err;
    }
  }

  async deleteBrand(id: string) {
    const [existing] = await this.repo.findBrand(id);
    if (!existing) throw new NotFoundException('Brand not found');
    await this.repo.softDeleteBrand(id);
    await this.catalogCache.onBrandOrCollectionWrite('delete_brand');
    this.softSideEffect('brand.delete.search', this.searchSync.publishDelete('brand', id));
    return { message: 'Deleted' };
  }

  async reorderBrands(body: unknown) {
    const { items } = reorderBrandsSchema.parse(body);
    await this.repo.reorderBrands(items);
    await this.catalogCache.onBrandOrCollectionWrite('reorder_brands');
    return { message: 'Reordered' };
  }

  async listProducts(query: {
    category?: string;
    brand?: string;
    minPrice?: number;
    maxPrice?: number;
    q?: string;
    sort?: string;
    featured?: boolean | string;
    age?: string;
    dimension?: string;
    page?: number;
    limit?: number;
  }) {
    const limit = query.limit ?? 20;
    const page = query.page ?? 1;
    const offset = (page - 1) * limit;
    const cacheKey = this.catalogCache.hashQuery({ ...query, page, limit });

    return this.catalogCache.getOrSet(`products:${cacheKey}`, CACHE_TTL.SHORT, async () => {
    let categoryId: string | undefined;
    let brandId: string | undefined;
    let productIds: string[] | undefined;
    let ageMinMonths: number | undefined;
    let ageMaxMonths: number | undefined;

    if (query.category) { const [c] = await this.repo.findCategoryBySlug(query.category); categoryId = c?.id; }
    if (query.brand) {
      const [b] = await this.repo.findBrandBySlug(query.brand);
      brandId = b?.id;
    }
    if (query.age) {
      const band = await this.resolveAgeBand(query.age);
      if (band) {
        ageMinMonths = band.ageMin;
        ageMaxMonths = band.ageMax;
      }
    }
    if (query.dimension) {
      const [type, slug] = query.dimension.split(':');
      if (type && slug) {
        const links = await this.repo.listProductIdsByDimension(type, slug);
        productIds = links.map((l) => l.productId);
        if (!productIds.length) {
          return { data: [], meta: { page, limit, total: 0 } };
        }
      }
    }

    const featured = query.featured === true || query.featured === 'true';
    const rows = await this.repo.listProducts({
      categoryId,
      brandId,
      minPrice: query.minPrice,
      maxPrice: query.maxPrice,
      q: query.q,
      sort: query.sort,
      featured,
      limit,
      offset,
      productIds,
      ageMinMonths,
      ageMaxMonths,
    });
    const data = await this.repo.mapToProductListItems(rows);
    const countResult = await this.repo.countProducts({
      categoryId,
      brandId,
      q: query.q,
      featured,
      minPrice: query.minPrice,
      maxPrice: query.maxPrice,
      productIds,
      ageMinMonths,
      ageMaxMonths,
    });
    const count = countResult[0]?.count ?? 0;
    return { data, meta: { page, limit, total: Number(count) } };
    });
  }

  /** Admin catalog list — includes inactive/draft products. */
  async adminListProducts(query: {
    category?: string;
    brand?: string;
    minPrice?: number;
    maxPrice?: number;
    q?: string;
    sort?: string;
    page?: number;
    limit?: number;
  }) {
    const limit = query.limit ?? 20;
    const page = query.page ?? 1;
    const offset = (page - 1) * limit;

    let categoryId: string | undefined;
    let brandId: string | undefined;
    if (query.category) {
      const [c] = await this.repo.findCategoryBySlug(query.category);
      categoryId = c?.id;
    }
    if (query.brand) {
      const [b] = await this.repo.findBrandBySlug(query.brand);
      brandId = b?.id;
    }

    const rows = await this.repo.listProducts({
      categoryId,
      brandId,
      minPrice: query.minPrice,
      maxPrice: query.maxPrice,
      q: query.q,
      sort: query.sort,
      limit,
      offset,
      includeInactive: true,
    });
    const countResult = await this.repo.countProducts({
      categoryId,
      brandId,
      minPrice: query.minPrice,
      maxPrice: query.maxPrice,
      q: query.q,
      includeInactive: true,
    });
    const data = await this.repo.mapToProductListItems(rows);
    const count = countResult[0]?.count ?? 0;
    return { data, meta: { page, limit, total: Number(count) } };
  }

  async listProductListItems(opts: {
    limit: number;
    sort?: string;
    featured?: boolean;
    productIds?: string[];
  }) {
    const rows = await this.repo.listProducts({
      limit: opts.limit,
      offset: 0,
      sort: opts.sort,
      featured: opts.featured,
      productIds: opts.productIds,
    });
    return this.repo.mapToProductListItems(rows);
  }

  listCollections(limit?: number) {
    const key = `collections:${limit ?? 'all'}`;
    return this.catalogCache.getOrSet(key, CACHE_TTL.MEDIUM, () => this.repo.listCollections(limit));
  }

  async getCollection(slug: string, limit = 20) {
    return this.catalogCache.getOrSet(`collection:${slug}:${limit}`, CACHE_TTL.SHORT, async () => {
    const [collection] = await this.repo.findCollectionBySlug(slug);
    if (!collection) throw new NotFoundException('Collection not found');
    const links = await this.repo.listCollectionProductIds(collection.id, limit);
    const productIds = links.map((l) => l.productId);
    const products = productIds.length
      ? await this.listProductListItems({ limit: productIds.length, productIds })
      : [];
    return { ...collection, products };
    });
  }

  async getFeaturedProducts(limit = 12) {
    const featured = await this.listProductListItems({
      limit,
      featured: true,
      sort: 'newest',
    });
    // Sparse featured flags leave homepage rails empty — pad with newest active SKUs.
    if (featured.length >= Math.min(8, limit)) return featured;

    const newest = await this.listProductListItems({ limit, sort: 'newest' });
    const seen = new Set(featured.map((p) => p.id));
    const merged = [...featured];
    for (const product of newest) {
      if (seen.has(product.id)) continue;
      seen.add(product.id);
      merged.push(product);
      if (merged.length >= limit) break;
    }
    return merged;
  }

  getNewArrivals(limit = 12) {
    return this.listProductListItems({ limit, sort: 'newest' });
  }

  getTrendingProducts(limit = 12) {
    return this.listProductListItems({ limit, sort: 'popular' });
  }

  async getBestSellers(limit = 12) {
    const [collection] = await this.repo.findCollectionBySlug('best-sellers');
    if (!collection) return this.getTrendingProducts(limit);
    const links = await this.repo.listCollectionProductIds(collection.id, limit);
    const productIds = links.map((l) => l.productId);
    if (!productIds.length) return this.getTrendingProducts(limit);
    return this.listProductListItems({ limit, productIds });
  }

  async getCategory(
    slug: string,
    query?: {
      page?: number;
      limit?: number;
      sort?: string;
      brand?: string;
      minPrice?: number;
      maxPrice?: number;
      age?: string;
    },
  ) {
    const limit = query?.limit ?? 20;
    const page = query?.page ?? 1;
    const sort = query?.sort ?? 'newest';
    const brand = query?.brand;
    const minPrice = query?.minPrice;
    const maxPrice = query?.maxPrice;
    const age = query?.age;
    const cacheKey = `category:${slug}:${page}:${limit}:${sort}:${brand ?? ''}:${minPrice ?? ''}:${maxPrice ?? ''}:${age ?? ''}`;
    return this.catalogCache.getOrSet(cacheKey, CACHE_TTL.SHORT, async () => {
    const [category] = await this.repo.findCategoryBySlug(slug);
    if (!category) throw new NotFoundException('Category not found');

    let brandId: string | undefined;
    let ageMinMonths: number | undefined;
    let ageMaxMonths: number | undefined;
    if (brand) {
      const [b] = await this.repo.findBrandBySlug(brand);
      brandId = b?.id;
    }
    if (age) {
      const band = await this.resolveAgeBand(age);
      if (band) {
        ageMinMonths = band.ageMin;
        ageMaxMonths = band.ageMax;
      }
    }

    const offset = (page - 1) * limit;
    const subcats = await this.repo.listSubcategories(category.id);
    const listFilters = {
      categoryId: category.id,
      brandId,
      minPrice,
      maxPrice,
      sort,
      limit,
      offset,
      ageMinMonths,
      ageMaxMonths,
    };
    const rows = await this.repo.listProducts(listFilters);
    const products = await this.repo.mapToProductListItems(rows);
    const countResult = await this.repo.countProducts({
      categoryId: category.id,
      brandId,
      minPrice,
      maxPrice,
      ageMinMonths,
      ageMaxMonths,
    });
    const [explore] = await this.repo.findExploreCanonicalForCategory(slug);
    const exploreCanonicalPath =
      explore?.canonicalPath ?? (explore ? `/explore/${explore.type}/${explore.slug}` : null);
    return {
      ...category,
      exploreCanonicalPath,
      subcategories: subcats.map((s) => ({
        id: s.id,
        name: s.name,
        slug: s.slug,
        imageUrl: s.imageUrl,
      })),
      products,
      meta: { page, limit, total: Number(countResult[0]?.count ?? 0) },
    };
    });
  }

  async getBrand(slug: string, limit = 20) {
    return this.catalogCache.getOrSet(`brand:${slug}:${limit}`, CACHE_TTL.SHORT, async () => {
    const [brand] = await this.repo.findBrandBySlug(slug);
    if (!brand) throw new NotFoundException('Brand not found');
    const rows = await this.repo.listProducts({ brandId: brand.id, limit, offset: 0 });
    const products = await this.repo.mapToProductListItems(rows);
    return { ...brand, products };
    });
  }

  async resolveAgeBand(ageSlug: string) {
    const [dim] = await this.repo.findAgeDimension(ageSlug);
    if (dim?.metadata && typeof dim.metadata === 'object') {
      const meta = dim.metadata as Record<string, unknown>;
      if (meta.ageMin != null && meta.ageMax != null) {
        return { ageMin: meta.ageMin as number, ageMax: meta.ageMax as number };
      }
    }
    return LEGACY_AGE_SLUGS[ageSlug] ?? null;
  }

  listAllCollections(filters?: { q?: string; limit?: number }) {
    return this.repo.listAllCollections(filters);
  }

  async createCollection(data: Record<string, unknown>) {
    const slug = (data.slug as string) || slugify(data.name as string);
    const [row] = await this.repo.createCollection({ ...data, slug } as never);
    await this.catalogCache.onBrandOrCollectionWrite('create_collection');
    this.softSideEffect('collection.create.search', this.searchSync.publishUpsert('collection', row!.id));
    return row;
  }

  async updateCollection(id: string, data: Record<string, unknown>) {
    const [row] = await this.repo.updateCollection(id, data as never);
    if (!row) throw new NotFoundException('Collection not found');
    await this.catalogCache.onBrandOrCollectionWrite('update_collection');
    this.softSideEffect('collection.update.search', this.searchSync.publishUpsert('collection', id));
    return row;
  }

  async deleteCollection(id: string) {
    await this.repo.softDeleteCollection(id);
    await this.catalogCache.onBrandOrCollectionWrite('delete_collection');
    this.softSideEffect('collection.delete.search', this.searchSync.publishDelete('collection', id));
    return { message: 'Deleted' };
  }

  async setCollectionProducts(id: string, items: Array<{ productId: string; sortOrder: number }>) {
    await this.repo.setCollectionProducts(id, items);
    await this.catalogCache.onBrandOrCollectionWrite('set_collection_products');
    return { message: 'Updated' };
  }

  async getProduct(slugOrId: string, userId?: string, guestId?: string): Promise<ProductPagePayload> {
    return this.buildProductPagePayload(slugOrId, userId, guestId);
  }

  private async buildProductPagePayload(slugOrId: string, userId?: string, guestId?: string): Promise<ProductPagePayload> {
    let [product] = await this.repo.findProductBySlug(slugOrId);
    if (!product) [product] = await this.repo.findProduct(slugOrId);
    if (!product) throw new NotFoundException('Product not found');

    await this.repo.incrementViewCount(product.id);
    this.analytics.recordView(product.id);
    await this.repo.upsertRecentlyViewed(product.id, userId, guestId);
    this.cxEvents?.emit({
      eventType: 'product.viewed',
      userId,
      guestId,
      brandId: product.brandId ?? undefined,
      payload: {
        productId: product.id,
        categoryId: product.categoryId,
        brandId: product.brandId,
        slug: product.slug,
        label: product.name,
      },
    });

    const variants = await this.repo.getVariants(product.id);
    const variantIds = variants.map((v) => v.id);

    const [
      images,
      videos,
      specifications,
      documents,
      categoryRow,
      brandRow,
      collections,
      invMap,
      effectivePrices,
      reviewRows,
      reviewBreakdown,
      recentlyViewed,
      activeCoupons,
      publicSettings,
    ] = await Promise.all([
      this.repo.getImages(product.id),
      this.repo.getVideos(product.id),
      this.repo.getSpecifications(product.id),
      this.repo.getDocuments(product.id),
      this.repo.findCategory(product.categoryId),
      product.brandId ? this.repo.findBrand(product.brandId) : Promise.resolve([]),
      this.repo.getCollectionsForProduct(product.id),
      this.repo.getVariantInventory(variantIds),
      this.pricing.getEffectiveVariantPrices(variantIds),
      this.repo.listReviewsByProduct(product.id, 10, 0, 'newest'),
      this.repo.getReviewBreakdown(product.id),
      this.repo.listRecentlyViewed(product.id, userId, guestId),
      this.pricing.listActiveCoupons(5),
      this.settings.getPublicSettings(),
    ]);

    const enrichedVariants = variants.map((v) => {
      const inv = invMap.get(v.id);
      const available = inv ? Math.max(0, inv.quantity - inv.reservedQuantity) : 0;
      const threshold = inv?.lowStockThreshold ?? 5;
      const effective = effectivePrices.get(v.id);
      return {
        id: v.id,
        sku: v.sku,
        price: effective?.price ?? v.price,
        compareAtPrice: effective?.compareAtPrice ?? v.compareAtPrice,
        mrp: v.mrp,
        costPrice: v.costPrice,
        attributes: (v.attributes ?? {}) as Record<string, string>,
        inStock: available > 0,
        stockQty: available,
        lowStock: available > 0 && available <= threshold,
        weightGrams: v.weightGrams,
        isDefault: v.isDefault,
      };
    });

    const defaultVariant = enrichedVariants.find((v) => v.isDefault) ?? enrichedVariants[0];
    const imageUrl = images[0]?.url ?? null;
    const brand = brandRow[0] ?? null;
    const category = categoryRow[0];
    if (!category) throw new NotFoundException('Category not found');

    const relationTypes = ['similar', 'also_bought', 'complete_the_set', 'age_progression'] as const;
    const relationResults: Record<string, Awaited<ReturnType<CatalogRepository['mapToProductListItems']>>> = {};
    for (const type of relationTypes) {
      const relIds = await this.repo.getRelatedProductIds(product.id, type);
      if (relIds.length) {
        const relProducts = await this.repo.listProducts({ productIds: relIds.map((r) => r.relatedProductId), limit: 8, offset: 0 });
        relationResults[type] = await this.repo.mapToProductListItems(relProducts);
      } else {
        relationResults[type] = [];
      }
    }

    if (!relationResults.similar?.length) {
      const similar = await this.repo.findSimilarProducts(product.categoryId, product.id, 8);
      relationResults.similar = await this.repo.mapToProductListItems(similar);
    }
    if (!relationResults.age_progression?.length && product.ageMax != null) {
      const ageProg = await this.repo.findAgeProgressionProducts(product.ageMin, product.ageMax, product.id, 8);
      relationResults.age_progression = await this.repo.mapToProductListItems(ageProg);
    }

    const reviewImageMap = await this.repo.getReviewImages(reviewRows.map((r) => r.id));
    const breakdown: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const row of reviewBreakdown) {
      const rating = row.rating as 1 | 2 | 3 | 4 | 5;
      if (rating >= 1 && rating <= 5) breakdown[rating] = Number(row.count);
    }

    const reviewCount = product.reviewCount ?? 0;
    const avgRating = product.averageRating ? parseFloat(product.averageRating) : 0;
    const pdpContent = (product.pdpContent ?? null) as PdpContent | null;
    const freeShippingThreshold = publicSettings && typeof publicSettings === 'object' && 'free_shipping_threshold' in publicSettings
      ? Number((publicSettings as Record<string, string>).free_shipping_threshold)
      : null;

    const inStock = enrichedVariants.some((v) => v.inStock);
    const totalWeightGrams = defaultVariant?.weightGrams ?? null;

    return {
      id: product.id,
      name: product.name,
      slug: product.slug,
      status: product.status,
      isActive: product.isActive,
      basePrice: product.basePrice,
      compareAtPrice: product.compareAtPrice,
      imageUrl,
      brandName: brand?.name ?? null,
      isFeatured: product.isFeatured,
      description: product.description,
      shortDescription: product.shortDescription,
      metaTitle: product.metaTitle,
      metaDescription: product.metaDescription,
      brand: brand ? { id: brand.id, name: brand.name, slug: brand.slug, logoUrl: brand.logoUrl } : null,
      category: { id: category.id, name: category.name, slug: category.slug },
      collections,
      hsnCode: product.hsnCode,
      gstRate: product.gstRate,
      ageMin: product.ageMin,
      ageMax: product.ageMax,
      safetyCertifications: product.safetyCertifications,
      averageRating: product.averageRating,
      reviewCount,
      canonicalUrl: product.canonicalUrl,
      ogImageUrl: product.ogImageUrl,
      variants: enrichedVariants,
      images: images.map((img) => ({
        id: img.id,
        url: img.url,
        alt: img.alt,
        sortOrder: img.sortOrder,
        blurHash: img.blurHash,
        width: img.width,
        height: img.height,
        variantId: img.variantId,
      })),
      videos: videos.map((v) => ({
        id: v.id,
        url: v.url,
        thumbnailUrl: v.thumbnailUrl,
        title: v.title,
        sortOrder: v.sortOrder,
      })),
      specifications: specifications.map((s) => ({
        key: s.specKey,
        value: s.specValue,
        sortOrder: s.sortOrder,
      })),
      documents: documents.map((d) => ({
        id: d.id,
        title: d.title,
        url: d.url,
        documentType: d.documentType,
      })),
      pdpContent,
      offers: {
        freeShippingThreshold,
        coupons: activeCoupons.map((c) => ({
          code: c.code,
          description: c.description ?? c.code,
          discountType: c.type,
          discountValue: c.value,
        })),
      },
      trust: TRUST_BULLETS,
      relations: {
        similar: relationResults.similar ?? [],
        alsoBought: relationResults.also_bought ?? [],
        completeTheSet: relationResults.complete_the_set ?? [],
        ageProgression: relationResults.age_progression ?? [],
      },
      recentlyViewed,
      reviewSummary: {
        averageRating: avgRating,
        reviewCount,
        breakdown,
      },
      reviews: reviewRows.map((r) => ({
        id: r.id,
        rating: r.rating,
        title: r.title,
        comment: r.comment,
        isVerifiedPurchase: r.isVerifiedPurchase,
        createdAt: r.createdAt?.toISOString() ?? new Date().toISOString(),
        authorName: r.authorName,
        images: reviewImageMap.get(r.id) ?? [],
      })),
      defaultSku: defaultVariant?.sku ?? null,
      totalWeightGrams,
      inStock,
    };
  }

  async slugExists(slug: string) {
    const [p] = await this.repo.findProductBySlug(slug);
    return Boolean(p);
  }

  async createProduct(data: Record<string, unknown>) {
    const slug = (data.slug as string) || slugify(data.name as string);
    const payload = {
      ...data,
      slug,
      isActive: data.isActive ?? true,
    };
    const [p] = await this.repo.createProduct(payload as never);
    if (p?.id) {
      await this.repo.ensureDefaultVariantAndInventory(p.id, {
        price: data.basePrice,
        compareAtPrice: data.compareAtPrice,
        initialStock: typeof data.initialStock === 'number' ? data.initialStock : Number(data.initialStock) || 0,
      });
    }
    // Cache/search must never block or crash the write path (Redis/Meili/queues optional).
    this.softSideEffect('create_product.cache', this.catalogCache.onProductWrite('create_product'));
    this.softSideEffect('create_product.search', this.searchSync.publishProductUpsert(p!.id));
    return p;
  }
  async updateProduct(id: string, data: Record<string, unknown>) {
    const started = Date.now();
    const [p] = await this.repo.updateProduct(id, data as never);
    if (!p) throw new NotFoundException('Product not found');
    const sqlMs = Date.now() - started;
    // Return after DB commit. Awaited Redis SCAN previously hung product updates → proxy 502.
    this.softSideEffect('update_product.cache', this.catalogCache.onProductWrite('update_product'));
    this.softSideEffect('update_product.search', this.searchSync.publishProductUpsert(id));
    this.logger.log(
      JSON.stringify({ msg: 'update_product', productId: id, sqlMs, status: 'ok' }),
    );
    return p;
  }
  async deleteProduct(id: string) {
    await this.repo.softDeleteProduct(id);
    this.softSideEffect('delete_product.cache', this.catalogCache.onProductWrite('delete_product'));
    this.softSideEffect('delete_product.search', this.searchSync.publishProductDelete(id));
    return { message: 'Deleted' };
  }

  listProductVariants(productId: string) {
    return this.repo.getVariants(productId);
  }

  async createProductVariant(productId: string, data: Record<string, unknown>) {
    const [product] = await this.repo.findProduct(productId);
    if (!product) throw new NotFoundException('Product not found');
    const [variant] = await this.repo.createVariant({
      productId,
      sku: (data.sku as string) ?? `${product.slug}-var`.slice(0, 100),
      price: String(data.price ?? product.basePrice ?? '0'),
      compareAtPrice: data.compareAtPrice != null ? String(data.compareAtPrice) : null,
      isDefault: Boolean(data.isDefault),
      attributes: (data.attributes as Record<string, unknown>) ?? {},
    } as never);
    if (variant) {
      await this.repo.ensureDefaultVariantAndInventory(productId);
      this.softSideEffect('product.variant.search', this.searchSync.publishProductUpsert(productId));
    }
    return variant;
  }

  async updateProductVariant(productId: string, variantId: string, data: Record<string, unknown>) {
    const variants = await this.repo.getVariants(productId);
    if (!variants.some((v) => v.id === variantId)) throw new NotFoundException('Variant not found');
    const [variant] = await this.repo.updateVariant(variantId, data as never);
    if (!variant) throw new NotFoundException('Variant not found');
    this.softSideEffect('product.variant.search', this.searchSync.publishProductUpsert(productId));
    return variant;
  }

  listProductImages(productId: string) {
    return this.repo.getImages(productId);
  }

  async addProductImages(
    productId: string,
    images: Array<{ url: string; alt?: string | null; variantId?: string | null; sortOrder?: number }>,
  ) {
    const [product] = await this.repo.findProduct(productId);
    if (!product) throw new NotFoundException('Product not found');
    const existing = await this.repo.getImages(productId);
    const created = [];
    for (let i = 0; i < images.length; i++) {
      const img = images[i]!;
      const [row] = await this.repo.createImage({
        productId,
        url: img.url,
        alt: img.alt ?? null,
        variantId: img.variantId ?? null,
        sortOrder: img.sortOrder ?? existing.length + i,
      } as never);
      if (row) created.push(row);
    }
    this.softSideEffect('product_images.cache', this.catalogCache.onProductWrite('product_images'));
    this.softSideEffect('product.variant.search', this.searchSync.publishProductUpsert(productId));
    return created;
  }

  async deleteProductImage(productId: string, imageId: string) {
    const images = await this.repo.getImages(productId);
    if (!images.some((img) => img.id === imageId)) throw new NotFoundException('Image not found');
    const [deleted] = await this.repo.deleteImage(imageId);
    if (!deleted) throw new NotFoundException('Image not found');
    this.softSideEffect('product_images.cache', this.catalogCache.onProductWrite('product_images'));
    this.softSideEffect('product.variant.search', this.searchSync.publishProductUpsert(productId));
    return { message: 'Deleted' };
  }
}
