import { BadRequestException, ConflictException, forwardRef, Inject, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import type { CardView, PDPView, ProductListItem, ProductView, SearchView, StorefrontPdpResponse } from '@repo/types';
import { toPDPView } from '@repo/types';

/** `GET admin/products/:id`: the storefront PDP envelope plus the admin-only search-meta block. */
export type AdminProductResponse = Omit<StorefrontPdpResponse, 'product'> & {
  product: PDPView & { searchMeta: ProductView['searchMeta'] };
};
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
import { stripProtectedProductFields } from './product-write.guard';
import { isUniqueFieldConflictForVariantUpdate } from './sku-conflict';
import { PricingService } from '../pricing/pricing.service';
import { SettingsService } from '../settings/settings.service';
import { ProductAnalyticsService } from '../plm/intelligence/product-analytics.service';
import { SearchSyncPublisherService } from '../search/sync/search-sync-publisher.service';
import { CxEventPublisher } from '../cx/events/cx-event.publisher';
import { ProductViewAssembler } from '../pim/product-view.assembler';
import { ProductViewTrackingService } from './product-view-tracking.service';
import { SlugManagerService } from '../seo/engines/slug-manager.service';
import { resolveFreeShippingThreshold } from '../cart/shipping-rule';

/**
 * The cacheable half of a PDP response.
 *
 * Carries a few identity fields alongside the payload so `getProduct` can emit
 * analytics and filter recently-viewed without re-reading the product.
 */
interface PublicPdpPayload {
  productId: string;
  brandId: string | null;
  categoryId: string;
  slug: string;
  name: string;
  product: PDPView;
  offers: StorefrontPdpResponse['offers'];
}

const LEGACY_AGE_SLUGS: Record<string, { ageMin: number; ageMax: number }> = {
  '0-12-months': { ageMin: 0, ageMax: 12 },
  '1-3-years': { ageMin: 12, ageMax: 36 },
  '3-5-years': { ageMin: 36, ageMax: 60 },
  '5-8-years': { ageMin: 60, ageMax: 96 },
  '8-12-years': { ageMin: 96, ageMax: 144 },
  '13-18-years': { ageMin: 156, ageMax: 216 },
  adults: { ageMin: 216, ageMax: 999 },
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
    private readonly productView: ProductViewAssembler,
    private readonly viewTracking: ProductViewTrackingService,
    @Optional() @Inject(forwardRef(() => CxEventPublisher))
    private readonly cxEvents?: CxEventPublisher,
    @Optional() @Inject(forwardRef(() => SlugManagerService))
    private readonly slugManager?: SlugManagerService,
  ) {}

  /** Lightweight existence check â€” never builds the public PDP (that path mutates views/analytics). */
  async requireProductRow(id: string) {
    const [product] = await this.repo.findProduct(id);
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }

  /**
   * A renamed slug must leave a 301 behind it, or every indexed URL, backlink
   * and Merchant Center link for that entity turns into a 404. Delegated to the
   * SEO slug manager (slug_history + redirects tables); the storefront resolves
   * those rows on a miss. Fire-and-forget: a bookkeeping failure must never
   * fail the admin write itself.
   */
  private recordSlugChange(entityType: string, entityId: string, oldSlug: string | null | undefined, newSlug: string | null | undefined, pathPrefix: string) {
    if (!this.slugManager || !oldSlug || !newSlug || oldSlug === newSlug) return;
    this.softSideEffect(`${entityType}.slug-change`, this.slugManager.onSlugChange({ entityType, entityId, oldSlug, newSlug, pathPrefix }));
  }

  private softSideEffect(label: string, work: Promise<unknown>) {
    void work.catch((err) => {
      this.logger.warn(
        `[side-effect] ${label} failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    });
  }

  listCategories(slugs?: string[]) {
    const key = slugs?.length ? `categories:${slugs.join(',')}` : 'categories';
    return this.catalogCache.getOrSet(key, CACHE_TTL.LONG, () => this.repo.listCategories(slugs));
  }

  listCategoryTree(slugs?: string[]) {
    const key = slugs?.length ? `category_tree:${slugs.join(',')}` : 'category_tree';
    return this.catalogCache.getOrSet(key, CACHE_TTL.LONG, () => this.repo.listCategoryTree(slugs));
  }
  listCategoriesWithCounts(limit?: number) { return this.repo.listCategoriesWithCounts(limit); }

  listAdminCategories(filters?: { q?: string; limit?: number; parentId?: string }) {
    return this.repo.listAdminCategories(filters);
  }

  listAdminCategoryOptions(filters?: { q?: string; limit?: number }) {
    return this.repo.listAdminCategoryOptions(filters);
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
    this.recordSlugChange('category', id, current.slug, slug, '/categories');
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
    const [current] = await this.repo.findBrand(id);
    if (!current) throw new NotFoundException('Brand not found');
    const parsed = updateBrandSchema.parse(data);
    const patch: Record<string, unknown> = { ...parsed };
    if (parsed.slug === undefined && parsed.name) {
      // keep existing slug unless provided
    } else if (parsed.slug !== undefined) {
      // Trimmed like createBrand: an untrimmed update left the brand on 292
      // products at "khilona-junction " — its page answered only at
      // /brands/khilona-junction%20 and the clean URL was a 404.
      patch.slug = (parsed.slug && parsed.slug.trim()) || (parsed.name ? slugify(parsed.name) : undefined);
    }
    try {
      const [b] = await this.repo.updateBrand(id, patch as never);
      if (!b) throw new NotFoundException('Brand not found');
      this.recordSlugChange('brand', id, current.slug, b.slug, '/brands');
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
    discount?: string;
    inStock?: boolean | string;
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
    let ageSlug: string | undefined;

    if (query.category) { const [c] = await this.repo.findCategoryBySlug(query.category); categoryId = c?.id; }
    if (query.brand) {
      const [b] = await this.repo.findBrandBySlug(query.brand);
      brandId = b?.id;
    }
    if (query.age) {
      const band = await this.resolveAgeBand(query.age);
      if (band) {
        ageSlug = query.age;
        ageMinMonths = band.ageMin;
        ageMaxMonths = band.ageMax;
      } else {
        // Unknown age slug: match nothing rather than everything.
        return { data: [], meta: { page, limit, total: 0 } };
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
    const inStockOnly = query.inStock === true || query.inStock === 'true' || query.inStock === '1';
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
      ageSlug,
      ageMinMonths,
      ageMaxMonths,
      discountBucket: query.discount,
      inStockOnly,
    });
    const data = await this.repo.mapToSearchViews(rows);
    const countResult = await this.repo.countProducts({
      categoryId,
      brandId,
      q: query.q,
      featured,
      minPrice: query.minPrice,
      maxPrice: query.maxPrice,
      productIds,
      ageSlug,
      ageMinMonths,
      ageMaxMonths,
      discountBucket: query.discount,
      inStockOnly,
    });
    const count = countResult[0]?.count ?? 0;
    return { data, meta: { page, limit, total: Number(count) } };
    });
  }

  /** Admin catalog list â€” includes inactive/draft products. */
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

  /** @deprecated storefront — use listCardViews or listSearchViews */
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

  async listCardViews(opts: {
    limit: number;
    sort?: string;
    featured?: boolean;
    productIds?: string[];
  }): Promise<CardView[]> {
    const rows = await this.repo.listProducts({
      limit: opts.limit,
      offset: 0,
      sort: opts.sort,
      featured: opts.featured,
      productIds: opts.productIds,
    });
    return this.repo.mapToCardViews(rows);
  }

  async listSearchViews(opts: {
    limit: number;
    sort?: string;
    featured?: boolean;
    productIds?: string[];
  }): Promise<SearchView[]> {
    const rows = await this.repo.listProducts({
      limit: opts.limit,
      offset: 0,
      sort: opts.sort,
      featured: opts.featured,
      productIds: opts.productIds,
    });
    return this.repo.mapToSearchViews(rows);
  }

  listCollections(limit?: number) {
    const key = `collections:${limit ?? 'all'}`;
    return this.catalogCache.getOrSet(key, CACHE_TTL.MEDIUM, () => this.repo.listCollections(limit));
  }

  async getCollection(slug: string, opts: { limit?: number; sort?: string } = {}) {
    const limit = opts.limit ?? 20;
    const sort = opts.sort;
    return this.catalogCache.getOrSet(
      `collection:${slug}:${limit}:${sort ?? 'curated'}`,
      CACHE_TTL.SHORT,
      async () => {
        const [collection] = await this.repo.findCollectionBySlug(slug);
        if (!collection) throw new NotFoundException('Collection not found');

        // Curated membership always wins when it exists, whatever the type —
        // an operator who has hand-picked products for a campaign expects to
        // see exactly those. Rules resolve the rest.
        const links = await this.repo.listCollectionProductIds(collection.id, limit);
        const curatedIds = links.map((l) => l.productId);
        if (curatedIds.length) {
          const products = await this.listCardViews({
            limit: curatedIds.length,
            productIds: curatedIds,
            // No explicit sort ⇒ keep the operator's curated order.
            sort,
          });
          return { ...collection, products, resolvedBy: 'manual' as const };
        }

        const products = await this.resolveRuleBasedProducts(collection.rules, limit, sort);
        return {
          ...collection,
          products,
          resolvedBy: products.length ? ('rules' as const) : ('empty' as const),
        };
      },
    );
  }

  /**
   * Product membership for a rule-driven collection.
   *
   * Collections have carried `collection_type` and a `rules` JSONB column since
   * the schema was written, and the admin has always been able to save rules —
   * but nothing ever read them, so every non-manual collection resolved to zero
   * products and looked broken on the storefront. Rules map onto the filters
   * `listProducts` already implements, so this adds a translation layer rather
   * than a second query path: the same WHERE clauses that serve the PLP facets
   * decide collection membership, and the two can't drift.
   *
   * Unknown keys are ignored rather than rejected, so a rules object saved by a
   * future admin build never empties a live campaign page.
   */
  private async resolveRuleBasedProducts(
    rules: Record<string, unknown> | null | undefined,
    limit: number,
    sort?: string,
  ): Promise<CardView[]> {
    if (!rules || typeof rules !== 'object' || Object.keys(rules).length === 0) return [];

    const num = (v: unknown): number | undefined => {
      const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN;
      return Number.isFinite(n) ? n : undefined;
    };
    const str = (v: unknown): string | undefined =>
      typeof v === 'string' && v.trim() ? v.trim() : undefined;

    const categorySlug = str(rules.categorySlug);
    const brandSlug = str(rules.brandSlug);

    const [category] = categorySlug ? await this.repo.findCategoryBySlug(categorySlug) : [];
    const [brand] = brandSlug ? await this.repo.findBrandBySlug(brandSlug) : [];

    // A rule naming a category or brand that no longer exists must return
    // nothing, not silently widen to the whole catalogue.
    if ((categorySlug && !category) || (brandSlug && !brand)) return [];

    const rows = await this.repo.listProducts({
      limit: Math.min(num(rules.limit) ?? limit, 100),
      offset: 0,
      sort: sort ?? str(rules.sort) ?? 'newest',
      categoryId: category?.id,
      brandId: brand?.id,
      minPrice: num(rules.priceMin),
      maxPrice: num(rules.priceMax),
      minDiscountPercent: num(rules.minDiscountPercent),
      featured: rules.featured === true ? true : undefined,
      inStockOnly: rules.inStock === true,
    });
    return this.repo.mapToCardViews(rows);
  }

  async getFeaturedProducts(limit = 12) {
    const featured = await this.listCardViews({
      limit,
      featured: true,
      sort: 'newest',
    });
    // Sparse featured flags leave homepage rails empty — pad with newest active SKUs.
    if (featured.length >= Math.min(8, limit)) return featured;

    const newest = await this.listCardViews({ limit, sort: 'newest' });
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
    return this.listCardViews({ limit, sort: 'newest' });
  }

  getTrendingProducts(limit = 12) {
    return this.listCardViews({ limit, sort: 'popular' });
  }

  async getBestSellers(limit = 12) {
    const [collection] = await this.repo.findCollectionBySlug('best-sellers');
    if (!collection) return this.getTrendingProducts(limit);
    const links = await this.repo.listCollectionProductIds(collection.id, limit);
    const productIds = links.map((l) => l.productId);
    if (!productIds.length) return this.getTrendingProducts(limit);
    return this.listCardViews({ limit, productIds });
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
      discount?: string;
      inStock?: boolean | string;
      subcategory?: string;
    },
  ) {
    const limit = query?.limit ?? 20;
    const page = query?.page ?? 1;
    const sort = query?.sort ?? 'newest';
    const brand = query?.brand;
    const minPrice = query?.minPrice;
    const maxPrice = query?.maxPrice;
    const age = query?.age;
    const discount = query?.discount;
    const inStockOnly = query?.inStock === true || query?.inStock === 'true' || query?.inStock === '1';
    const subcategory = query?.subcategory;
    const cacheKey = `category:${slug}:${page}:${limit}:${sort}:${brand ?? ''}:${minPrice ?? ''}:${maxPrice ?? ''}:${age ?? ''}:${discount ?? ''}:${inStockOnly}:${subcategory ?? ''}`;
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
    // Subcategory slugs are only unique within their parent category (not
    // globally), so this must be resolved scoped to `category.id` — the
    // storefront previously tried to link straight to `/categories/{sub
    // .slug}` as if it were its own top-level category page, which always
    // 404'd since subcategories aren't rows in the categories table.
    let subcategoryId: string | undefined;
    if (subcategory) {
      const [sub] = await this.repo.findSubcategoryBySlug(category.id, subcategory);
      subcategoryId = sub?.id;
    }

    const offset = (page - 1) * limit;
    const subcats = await this.repo.listSubcategories(category.id);
    const listFilters = {
      categoryId: category.id,
      subcategoryId,
      brandId,
      minPrice,
      maxPrice,
      sort,
      limit,
      offset,
      ageMinMonths,
      ageMaxMonths,
      discountBucket: discount,
      inStockOnly,
    };
    const rows = await this.repo.listProducts(listFilters);
    const products = await this.repo.mapToSearchViews(rows);
    const countResult = await this.repo.countProducts({
      categoryId: category.id,
      subcategoryId,
      brandId,
      minPrice,
      maxPrice,
      ageMinMonths,
      ageMaxMonths,
      discountBucket: discount,
      inStockOnly,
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
        description: s.description ?? null,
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
    const products = await this.repo.mapToSearchViews(rows);
    // How many the brand really has: the page shows the first `limit`, and
    // the storefront loads the rest from `/products?brand=` (same query, same order).
    const countResult = await this.repo.countProducts({ brandId: brand.id });
    return { ...brand, products, productCount: Number(countResult[0]?.count ?? products.length) };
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

  /** Curated membership of a collection, for the admin editor's product picker. */
  async listCollectionProducts(id: string) {
    const [collection] = await this.repo.findCollectionById(id);
    if (!collection) throw new NotFoundException('Collection not found');
    const rows = await this.repo.listAllCollectionProductIds(id);
    return rows.map((r) => ({ productId: r.productId, sortOrder: r.sortOrder }));
  }

  async setCollectionProducts(id: string, items: Array<{ productId: string; sortOrder: number }>) {
    await this.repo.setCollectionProducts(id, items);
    await this.catalogCache.onBrandOrCollectionWrite('set_collection_products');
    return { message: 'Updated' };
  }

  /**
   * Internal/admin ProductView read — no analytics / recently-viewed side effects.
   * Prefer this over getProduct() for PLM validation, quality, and exports.
   */
  async getProductView(slugOrId: string): Promise<PDPView> {
    const view = await this.productView.assembleBySlugOrId(slugOrId, { includeCost: false });
    return toPDPView(view);
  }

  /**
   * What `GET admin/products/:id` returns to the wizard and preview page.
   *
   * This used to be getProduct() — the PUBLIC storefront PDP: served from the
   * 60s `pdp:` cache, and recording a product view + `product.viewed` CX event
   * for every wizard open. The cache is why saves "did not persist": after a
   * save the wizard refetches this endpoint, got the pre-save cached payload,
   * and re-seeded its form from it. Admin reads are now assembled fresh from
   * the database with no analytics side effects. Same `{ product }` envelope
   * so existing consumers keep working; the storefront-only tail (offers,
   * recently viewed) is empty because it has no meaning in the admin.
   */
  async getAdminProduct(id: string): Promise<AdminProductResponse> {
    const view = await this.productView.assembleBySlugOrId(id, { includeCost: false });
    // toPDPView() is the storefront projection and drops searchMeta (search
    // keywords are not customer-facing). The wizard edits them, so the admin
    // envelope carries the block alongside the PDP view.
    const product = { ...toPDPView(view), searchMeta: view.searchMeta };
    return { product, offers: { freeShippingThreshold: null, coupons: [] }, recentlyViewed: [] };
  }

  /**
   * The visitor-independent 95% of a PDP response.
   *
   * Split out so it can be cached: this is ~30 queries across roughly ten
   * sequential waves — the single most expensive public endpoint in the API,
   * and previously the only method in this service not wrapped in
   * `catalogCache.getOrSet` while its neighbours (listProducts, getCategory,
   * getCollection, getBrand) all were.
   *
   * Nothing here depends on who is asking, so one shopper's build serves
   * everyone for the TTL. Per-visitor data (recently-viewed) is merged in by
   * the caller and never enters this cache entry.
   */
  private async buildPublicPdp(slugOrId: string): Promise<PublicPdpPayload> {
    // publicOnly: a draft or deactivated product is a 404 here, as it already is
    // in the listing. Before 23 Nov 2026 any product, unreviewed drafts included,
    // was readable by slug or id.
    const view = await this.productView.assembleBySlugOrId(slugOrId, {
      includeCost: false,
      publicOnly: true,
    });
    const productId = view.id;
    const pdp: PDPView = toPDPView(view);

    // Enrich recommendations from catalog relations as CardView projections.
    // All relation types are fetched in ONE query, then product details are fetched
    // in ONE more query for all relation IDs combined — avoiding the prior N+1 pattern.
    const RELATION_TYPES = ['similar', 'also_bought', 'complete_the_set', 'age_progression'] as const;
    const relIdsByType = await this.repo.getAllRelatedProductIdsByType(productId, [...RELATION_TYPES]);
    const allRelatedIds = Array.from(new Set([...relIdsByType.values()].flat()));

    const relProductMap = new Map<string, CardView>();
    if (allRelatedIds.length) {
      const relProducts = await this.repo.listProducts({ productIds: allRelatedIds, limit: 40, offset: 0 });
      const cards = await this.repo.mapToCardViews(relProducts);
      for (const card of cards) {
        relProductMap.set(card.id, card);
      }
    }

    const relationCards: Record<string, CardView[]> = {};
    for (const type of RELATION_TYPES) {
      const ids = relIdsByType.get(type) ?? [];
      relationCards[type] = ids
        .map((id) => relProductMap.get(id))
        .filter((c): c is CardView => c !== undefined)
        .slice(0, 8);
    }

    // Independent fallback lookups (neither depends on the other's result) —
    // were sequential, each paying its own round-trip + media-resolve cost.
    const needsSimilarFallback = !relationCards.similar?.length;
    const needsAgeProgressionFallback =
      !relationCards.age_progression?.length && view.general.ageMax != null;
    const [similarFallback, ageProgressionFallback] = await Promise.all([
      needsSimilarFallback
        ? this.repo
            .findSimilarProducts(view.general.category.id, productId, 8)
            .then((rows) => this.repo.mapToCardViews(rows))
        : Promise.resolve(null),
      needsAgeProgressionFallback
        ? this.repo
            .findAgeProgressionProducts(view.general.ageMin, view.general.ageMax, productId, 8)
            .then((rows) => this.repo.mapToCardViews(rows))
        : Promise.resolve(null),
    ]);
    if (similarFallback) relationCards.similar = similarFallback;
    if (ageProgressionFallback) relationCards.age_progression = ageProgressionFallback;

    const listToProductList = (cards: CardView[]): ProductListItem[] =>
      cards.map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        basePrice: c.pricing.sellingPrice,
        compareAtPrice: c.pricing.compareAtPrice,
        imageUrl: c.thumbnailUrl,
        brandName: c.brand?.name ?? null,
        isFeatured: c.flags.featured || c.flags.bestSeller,
      }));

    pdp.recommendations = {
      related: listToProductList(relationCards.similar ?? []),
      frequentlyBoughtTogether: listToProductList(relationCards.also_bought ?? []),
      accessories: listToProductList(relationCards.complete_the_set ?? []),
      upsell: [],
      crossSell: [],
      sameBrand: [],
      ageProgression: listToProductList(relationCards.age_progression ?? []),
    };

    // Reviews hydrate (assembler stubs empty items)
    const [reviewRows, reviewBreakdown, activeCoupons, publicSettings] = await Promise.all([
      this.repo.listReviewsByProduct(productId, 10, 0, 'newest'),
      this.repo.getReviewBreakdown(productId),
      this.pricing.listActiveCoupons(5),
      this.settings.getPublicSettings(),
    ]);
    const reviewImageMap = await this.repo.getReviewImages(reviewRows.map((r) => r.id));
    const breakdown: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const row of reviewBreakdown) {
      const rating = row.rating as 1 | 2 | 3 | 4 | 5;
      if (rating >= 1 && rating <= 5) breakdown[rating] = Number(row.count);
    }
    pdp.reviews = {
      summary: {
        averageRating: Number(view.reviews.summary.averageRating ?? 0),
        reviewCount: view.reviews.summary.reviewCount ?? 0,
        breakdown,
      },
      items: reviewRows.map((r) => ({
        id: r.id,
        rating: r.rating,
        title: r.title,
        comment: r.comment,
        isVerifiedPurchase: r.isVerifiedPurchase,
        createdAt: r.createdAt?.toISOString() ?? new Date().toISOString(),
        authorName: r.authorName,
        images: reviewImageMap.get(r.id) ?? [],
      })),
    };

    // Same parser as the cart, so the PDP can never advertise a threshold the
    // checkout will not honour (a blank setting used to read as "above ₹0").
    const freeShippingThreshold = resolveFreeShippingThreshold(
      publicSettings && typeof publicSettings === 'object'
        ? (publicSettings as Record<string, unknown>).free_shipping_threshold
        : null,
    );

    return {
      productId,
      brandId: view.general.brand?.id ?? null,
      categoryId: view.general.category.id,
      slug: view.slug,
      name: view.general.name,
      product: pdp,
      offers: {
        freeShippingThreshold,
        coupons: activeCoupons.map((c) => ({
          code: c.code,
          description: c.description ?? c.code,
          discountType: c.type,
          discountValue: c.value,
        })),
      },
    };
  }

  async getProduct(slugOrId: string, userId?: string, guestId?: string): Promise<StorefrontPdpResponse> {
    // Cached build and per-visitor tail resolved together. The cached half is
    // identical for every shopper; only recentlyViewed depends on who is asking.
    const [payload, recentlyViewedRows] = await Promise.all([
      this.catalogCache.getOrSet(`pdp:${slugOrId}`, CACHE_TTL.SHORT, () =>
        this.buildPublicPdp(slugOrId),
      ),
      this.repo.listRecentlyViewedForVisitor(userId, guestId),
    ]);

    // Buffered in Redis and flushed periodically rather than written here. This
    // used to be an UPDATE on the widest table in the schema plus a
    // read-modify-write upsert, on every product view — a row-level write lock
    // on the hottest read path, producing a dead tuple per view and bloating
    // all eleven products indexes.
    //
    // An anonymous read is NOT a view. The storefront renders product pages,
    // the Merchant feed and sitemaps from its server with no identity, so
    // counting those made every page regeneration and every feed refresh (one
    // call per product) look like shopper interest. A browser reports a real
    // page view through recordProductView(); apps that read this endpoint
    // with a user or guest id are still counted here.
    if (userId || guestId) this.trackView(payload, userId, guestId);

    return {
      product: payload.product,
      offers: payload.offers,
      // Fetched without the exclusion (the product id was not known yet, since
      // both halves resolve in parallel), so drop the current product here.
      recentlyViewed: recentlyViewedRows.filter((r) => r.id !== payload.productId).slice(0, 8),
    };
  }


  /**
   * A shopper actually looked at this product page (browser beacon).
   * Resolves through the same cached payload as the page itself, so it costs
   * no extra query on a warm cache.
   */
  async recordProductView(slugOrId: string, userId?: string, guestId?: string): Promise<void> {
    const payload = await this.catalogCache.getOrSet(`pdp:${slugOrId}`, CACHE_TTL.SHORT, () =>
      this.buildPublicPdp(slugOrId),
    );
    this.trackView(payload, userId, guestId);
  }

  private trackView(
    payload: { productId: string; brandId?: string | null; categoryId?: string | null; slug: string; name: string },
    userId?: string,
    guestId?: string,
  ): void {
    this.viewTracking.recordView(payload.productId, userId, guestId);
    this.analytics.recordView(payload.productId);
    this.cxEvents?.emit({
      eventType: 'product.viewed',
      userId,
      guestId,
      brandId: payload.brandId ?? undefined,
      payload: {
        productId: payload.productId,
        categoryId: payload.categoryId,
        brandId: payload.brandId,
        slug: payload.slug,
        label: payload.name,
      },
    });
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
  /**
   * Cache/search side effects for a product row that was inserted elsewhere
   * (the PLM draft create writes product + variant + inventory + draft in one
   * transaction and calls this after commit). Same two effects as createProduct.
   */
  notifyProductCreated(id: string) {
    this.softSideEffect('create_product.cache', this.catalogCache.onProductWrite('create_product', id));
    this.softSideEffect('create_product.search', this.searchSync.publishProductUpsert(id));
  }

  /**
   * Same for a product whose filterable data changed outside this service —
   * discovery memberships (age/interest/occasion) are indexed as
   * `dimensionSlugs` and cached in the product listings, so a membership
   * save that skipped this left the search index and the /products cache
   * stale until the product happened to be edited again.
   */
  notifyProductUpdated(id: string, source = 'discovery') {
    this.softSideEffect(`${source}.cache`, this.catalogCache.onProductWrite(source, id));
    this.softSideEffect(`${source}.search`, this.searchSync.publishProductUpsert(id, source));
  }

  /**
   * A variant edit on a live product is an unpublished change too.
   *
   * `updateProduct` sets this flag for product-row edits, but variant pricing
   * (MRP, selling price, cost) lives on `product_variants` and never went
   * through it — so a published product whose MRP had just been corrected
   * still reported "Published ✓" and offered no way to push the change live.
   *
   * Idempotent and cheap: one UPDATE, and only when the flag is not already set.
   */
  async markVariantChangeUnpublished(productId: string) {
    const [before] = await this.repo.findProduct(productId);
    if (!before || before.status !== 'published' || before.unpublishedChanges) return;
    await this.repo.updateProduct(productId, { unpublishedChanges: true } as never);
  }

  async updateProduct(id: string, data: Record<string, unknown>) {
    const started = Date.now();
    const patch = stripProtectedProductFields(data);
    if (Object.keys(patch).length === 0) throw new BadRequestException('Nothing to update');
    const [before] = await this.repo.findProduct(id);
    if (!before) throw new NotFoundException('Product not found');
    // If the product is published and this isn't a publish/unpublish operation,
    // mark it as having unpublished changes so the admin UI can show the correct state.
    if (
      before.status === 'published' &&
      !patch.unpublishedChanges &&
      patch.status !== 'published' &&
      patch.status !== 'draft'
    ) {
      patch.unpublishedChanges = true;
    }
    const [p] = await this.repo.updateProduct(id, patch as never);
    if (!p) throw new NotFoundException('Product not found');
    this.recordSlugChange('product', id, before.slug, p.slug, '/products');
    const sqlMs = Date.now() - started;
    // Return after DB commit. Awaited Redis SCAN previously hung product updates â†’ proxy 502.
    this.softSideEffect('update_product.cache', this.catalogCache.onProductWrite('update_product', id));
    this.softSideEffect('update_product.search', this.searchSync.publishProductUpsert(id));
    this.logger.log(
      JSON.stringify({ msg: 'update_product', productId: id, sqlMs, status: 'ok' }),
    );
    return p;
  }
  async deleteProduct(id: string) {
    await this.repo.softDeleteProduct(id);
    this.softSideEffect('delete_product.cache', this.catalogCache.onProductWrite('delete_product', id));
    this.softSideEffect('delete_product.search', this.searchSync.publishProductDelete(id));
    return { message: 'Deleted' };
  }

  listProductVariants(productId: string) {
    return this.repo.getVariants(productId);
  }

  async createProductVariant(productId: string, data: Record<string, unknown>) {
    const [product] = await this.repo.findProduct(productId);
    if (!product) throw new NotFoundException('Product not found');
    const label = typeof data.label === 'string' ? data.label.trim() : '';
    const attributes =
      (data.attributes as Record<string, unknown>) ??
      (label ? { custom: label } : {});
    const [variant] = await this.repo.createVariant({
      productId,
      sku: (data.sku as string) ?? `${product.slug}-${label || 'custom'}`.replace(/[^a-zA-Z0-9-]/g, '-').slice(0, 100),
      price: String(data.price ?? product.basePrice ?? '0'),
      compareAtPrice: data.compareAtPrice != null ? String(data.compareAtPrice) : null,
      mrp: data.mrp != null ? String(data.mrp) : null,
      barcode: typeof data.barcode === 'string' ? data.barcode : null,
      isDefault: Boolean(data.isDefault),
      attributes,
      isActive: data.isActive === false ? false : true,
      lifecycleStatus: typeof data.lifecycleStatus === 'string' ? data.lifecycleStatus : 'new',
    } as never);
    if (variant) {
      await this.repo.ensureDefaultVariantAndInventory(productId);
      await this.markVariantChangeUnpublished(productId);
      this.softSideEffect('product.variant.search', this.searchSync.publishProductUpsert(productId));
    }
    return variant;
  }

  async updateProductVariant(productId: string, variantId: string, data: Record<string, unknown>) {
    const variants = await this.repo.getVariants(productId);
    if (!variants.some((v) => v.id === variantId)) throw new NotFoundException('Variant not found');

    const sku = typeof data.sku === 'string' ? data.sku.trim() : '';
    if (sku) {
      const conflict = await this.repo.findVariantBySku(sku);
      if (conflict && isUniqueFieldConflictForVariantUpdate(conflict.variantId, variantId)) {
        throw new ConflictException({
          message: 'SKU already exists.',
          error: 'SKU_CONFLICT',
          details: [{ field: 'sku', message: 'SKU already exists.' }],
          meta: {
            sku,
            softDeletedProductId: conflict.productDeletedAt ? conflict.productId : null,
            softDeletedProductName: conflict.productDeletedAt ? conflict.productName : conflict.productName,
            softDeleted: Boolean(conflict.productDeletedAt || conflict.variantDeletedAt),
            conflictingProductId: conflict.productId,
          },
        });
      }
    }

    const barcode = typeof data.barcode === 'string' ? data.barcode.trim() : '';
    if (barcode) {
      const conflict = await this.repo.findVariantByBarcode(barcode);
      if (conflict && isUniqueFieldConflictForVariantUpdate(conflict.variantId, variantId)) {
        throw new ConflictException({
          message: 'Barcode already exists.',
          error: 'BARCODE_CONFLICT',
          details: [{ field: 'barcode', message: 'Barcode already exists.' }],
          meta: {
            barcode,
            softDeletedProductId: conflict.productDeletedAt ? conflict.productId : null,
            softDeletedProductName: conflict.productName,
            softDeleted: Boolean(conflict.productDeletedAt || conflict.variantDeletedAt),
            conflictingProductId: conflict.productId,
          },
        });
      }
    }

    const patch: Record<string, unknown> = {};
    for (const key of [
      'sku',
      'barcode',
      'mpn',
      'price',
      'compareAtPrice',
      'mrp',
      'costPrice',
      'weightGrams',
      'lengthCm',
      'widthCm',
      'heightCm',
      'packageType',
      'isFragile',
      'codAvailable',
      'attributes',
      'isDefault',
      'isActive',
      'lifecycleStatus',
    ] as const) {
      if (key in data) patch[key] = data[key];
    }
    if (typeof patch.isActive === 'boolean') {
      patch.lifecycleStatus =
        patch.isActive === false
          ? 'disabled'
          : typeof patch.lifecycleStatus === 'string'
            ? patch.lifecycleStatus
            : 'active';
    }

    try {
      const [variant] = await this.repo.updateVariant(variantId, patch as never);
      if (!variant) throw new NotFoundException('Variant not found');
      await this.markVariantChangeUnpublished(productId);
      this.softSideEffect('product.variant.search', this.searchSync.publishProductUpsert(productId));
      return variant;
    } catch (err) {
      if (err instanceof ConflictException || err instanceof NotFoundException) throw err;
      if (err instanceof Error && /unique|duplicate/i.test(err.message)) {
        throw new ConflictException({
          message: 'SKU or barcode already exists.',
          error: 'SKU_CONFLICT',
          details: [{ field: 'sku', message: 'SKU or barcode already exists.' }],
          meta: { sku: sku || null },
        });
      }
      throw err;
    }
  }

  async deleteProductVariant(productId: string, variantId: string) {
    const variants = await this.repo.getVariants(productId);
    const target = variants.find((v) => v.id === variantId);
    if (!target) throw new NotFoundException('Variant not found');

    const ordered = await this.repo.variantHasOrders(variantId);
    if (ordered) {
      throw new ConflictException({
        message: 'This variant has orders and cannot be deleted. Disable it instead.',
        error: 'VARIANT_LOCKED',
      });
    }

    await this.repo.updateVariant(variantId, {
      deletedAt: new Date(),
      isActive: false,
      lifecycleStatus: 'disabled',
    } as never);
    await this.markVariantChangeUnpublished(productId);
    this.softSideEffect('product.variant.search', this.searchSync.publishProductUpsert(productId));
    return { message: 'Deleted' };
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
    this.softSideEffect('product_images.cache', this.catalogCache.onProductWrite('product_images', productId));
    this.softSideEffect('product.variant.search', this.searchSync.publishProductUpsert(productId));
    return created;
  }

  async deleteProductImage(productId: string, imageId: string) {
    const images = await this.repo.getImages(productId);
    if (!images.some((img) => img.id === imageId)) throw new NotFoundException('Image not found');
    const [deleted] = await this.repo.deleteImage(imageId);
    if (!deleted) throw new NotFoundException('Image not found');
    this.softSideEffect('product_images.cache', this.catalogCache.onProductWrite('product_images', productId));
    this.softSideEffect('product.variant.search', this.searchSync.publishProductUpsert(productId));
    return { message: 'Deleted' };
  }
}
