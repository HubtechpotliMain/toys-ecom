import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, gte, gt, ilike, inArray, isNotNull, isNull, lt, lte, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import {
  brands,
  categories,
  collectionProducts,
  collections,
  createDatabase,
  discoveryDimensionProducts,
  discoveryDimensions,
  inventory,
  orderItems,
  productDocuments,
  productSearchMeta,
  productImages,
  productRelations,
  productSpecifications,
  productVariants,
  productVideos,
  products,
  recentlyViewed,
  reviewImages,
  reviews,
  subcategories,
  users,
} from '@repo/database';
import { DRIZZLE } from '../../common/constants';
import { MediaResolverService } from '../pim/media-resolver.service';
import { cardThumbnail } from '../pim/media-resolver';

/**
 * The exact columns a product card needs.
 *
 * `db.select()` with no argument selects all 38 columns of `products`,
 * including four values that are large and never rendered on a card:
 * `description`, `pdpContent` (the entire PDP body), `schemaMarkup` and
 * `safetyCertifications`. Those push a row past the inline threshold, so each
 * one additionally costs a TOAST fetch and decompression — up to 100 extra
 * index lookups into pg_toast_products for a single 20-item page.
 *
 * `mapToSearchViews`, the only consumer of these rows, reads exactly the
 * columns listed here. Projecting explicitly is also what allows the partial
 * PLP indexes to serve an index-only scan.
 */
export const PRODUCT_CARD_COLUMNS = {
  id: products.id,
  name: products.name,
  slug: products.slug,
  basePrice: products.basePrice,
  compareAtPrice: products.compareAtPrice,
  isFeatured: products.isFeatured,
  brandId: products.brandId,
  categoryId: products.categoryId,
  averageRating: products.averageRating,
  reviewCount: products.reviewCount,
  ageMin: products.ageMin,
  ageMax: products.ageMax,
  updatedAt: products.updatedAt,
} as const;

const BEST_SELLER_MIN_UNITS = 3;
const BEST_SELLER_LIMIT = 20;
const BEST_SELLER_CACHE_MS = 10 * 60 * 1000;

@Injectable()
export class CatalogRepository {
  constructor(
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
    private readonly mediaResolver: MediaResolverService,
  ) {}
  private get db() { return this.drizzle.db; }

  private bestSellerCache: { at: number; ids: Set<string> } | null = null;

  /**
   * Products that genuinely sell: at least BEST_SELLER_MIN_UNITS units across
   * confirmed, shipped or delivered orders in the last 30 days, top
   * BEST_SELLER_LIMIT by units. The listing "Bestseller" badge used to be the
   * `isFeatured` flag, so every featured product (91 live) claimed to be a
   * bestseller whatever it sold. Cached per process for 10 minutes; a failed
   * query means no badge rather than a wrong one.
   */
  async bestSellerIds(): Promise<Set<string>> {
    const now = Date.now();
    if (this.bestSellerCache && now - this.bestSellerCache.at < BEST_SELLER_CACHE_MS) {
      return this.bestSellerCache.ids;
    }
    let ids = new Set<string>();
    try {
      const rows = await this.db.execute(sql`
        SELECT pv.product_id AS product_id
        FROM order_items oi
        JOIN orders o ON o.id = oi.order_id
        JOIN product_variants pv ON pv.id = oi.variant_id
        WHERE o.status IN ('confirmed', 'shipped', 'delivered')
          AND o.created_at >= NOW() - INTERVAL '30 days'
        GROUP BY pv.product_id
        HAVING SUM(oi.quantity) >= ${BEST_SELLER_MIN_UNITS}
        ORDER BY SUM(oi.quantity) DESC
        LIMIT ${BEST_SELLER_LIMIT}
      `);
      ids = new Set((rows as unknown as Array<{ product_id: string }>).map((r) => r.product_id));
    } catch {
      ids = new Set();
    }
    this.bestSellerCache = { at: now, ids };
    return ids;
  }

  listCategories(slugs?: string[]) { 
    const conditions = [isNull(categories.deletedAt), eq(categories.isActive, true)];
    if (slugs?.length) conditions.push(inArray(categories.slug, slugs));
    return this.db.select().from(categories).where(and(...conditions)).orderBy(asc(categories.sortOrder)); 
  }

  async listCategoryTree(slugs?: string[]) {
    const cats = await this.listCategories(slugs);
    if (cats.length === 0) return [];
    
    const subcats = await this.db
      .select()
      .from(subcategories)
      .where(and(
        isNull(subcategories.deletedAt), 
        eq(subcategories.isActive, true),
        inArray(subcategories.categoryId, cats.map(c => c.id))
      ))
      .orderBy(asc(subcategories.sortOrder));
      
    return cats.map((cat) => ({
      ...cat,
      subcategories: subcats.filter((sub) => sub.categoryId === cat.id),
    }));
  }

  listAdminCategories(filters?: { q?: string; limit?: number; parentId?: string }) {
    const parent = alias(categories, 'parent_category');
    const conds = [isNull(categories.deletedAt)];
    if (filters?.q) {
      const term = `%${filters.q}%`;
      conds.push(or(ilike(categories.name, term), ilike(categories.slug, term))!);
    }
    if (filters?.parentId) conds.push(eq(categories.parentId, filters.parentId));

    return this.db
      .select({
        id: categories.id,
        name: categories.name,
        slug: categories.slug,
        imageUrl: categories.imageUrl,
        sortOrder: categories.sortOrder,
        isActive: categories.isActive,
        isFeatured: categories.isFeatured,
        parentId: categories.parentId,
        parentName: parent.name,
        productCount: sql<number>`cast((
          select count(*)::int from products p
          where p.category_id = ${categories.id}
            and p.deleted_at is null
            and p.is_active = true
            and p.status = 'published'
        ) as int)`,
        updatedAt: categories.updatedAt,
      })
      .from(categories)
      .leftJoin(parent, eq(parent.id, categories.parentId))
      .where(and(...conds))
      .orderBy(asc(categories.sortOrder), asc(categories.name))
      .limit(filters?.limit ?? 100);
  }

  listAdminCategoryOptions(filters?: { q?: string; limit?: number }) {
    const conds = [isNull(categories.deletedAt), eq(categories.isActive, true)];
    if (filters?.q) {
      const term = `%${filters.q}%`;
      conds.push(or(ilike(categories.name, term), ilike(categories.slug, term))!);
    }
    return this.db
      .select({
        id: categories.id,
        name: categories.name,
        slug: categories.slug,
        isActive: categories.isActive,
      })
      .from(categories)
      .where(and(...conds))
      .orderBy(asc(categories.name))
      .limit(filters?.limit ?? 25);
  }

  async findAdminCategoryDetail(id: string) {
    const parent = alias(categories, 'parent_category');
    const [row] = await this.db
      .select({
        id: categories.id,
        name: categories.name,
        slug: categories.slug,
        description: categories.description,
        imageUrl: categories.imageUrl,
        sortOrder: categories.sortOrder,
        isActive: categories.isActive,
        isFeatured: categories.isFeatured,
        parentId: categories.parentId,
        parentName: parent.name,
        metaTitle: categories.metaTitle,
        metaDescription: categories.metaDescription,
        productCount: sql<number>`cast((
          select count(*)::int from products p
          where p.category_id = ${categories.id}
            and p.deleted_at is null
            and p.is_active = true
            and p.status = 'published'
        ) as int)`,
        createdAt: categories.createdAt,
        updatedAt: categories.updatedAt,
      })
      .from(categories)
      .leftJoin(parent, eq(parent.id, categories.parentId))
      .where(and(eq(categories.id, id), isNull(categories.deletedAt)))
      .limit(1);

    if (!row) return null;

    const subs = await this.listAdminSubcategories(id);
    return { ...row, subcategories: subs };
  }

  listAdminSubcategories(categoryId: string) {
    return this.db
      .select({
        id: subcategories.id,
        categoryId: subcategories.categoryId,
        name: subcategories.name,
        slug: subcategories.slug,
        description: subcategories.description,
        imageUrl: subcategories.imageUrl,
        sortOrder: subcategories.sortOrder,
        isActive: subcategories.isActive,
      })
      .from(subcategories)
      .where(and(eq(subcategories.categoryId, categoryId), isNull(subcategories.deletedAt)))
      .orderBy(asc(subcategories.sortOrder), asc(subcategories.name));
  }

  findSubcategory(id: string) {
    return this.db
      .select()
      .from(subcategories)
      .where(and(eq(subcategories.id, id), isNull(subcategories.deletedAt)))
      .limit(1);
  }

  findSubcategoryBySlug(categoryId: string, slug: string, excludeId?: string) {
    const conds = [
      eq(subcategories.categoryId, categoryId),
      sql`lower(${subcategories.slug}) = lower(${slug})`,
      isNull(subcategories.deletedAt),
    ];
    if (excludeId) conds.push(sql`${subcategories.id} != ${excludeId}`);
    return this.db.select().from(subcategories).where(and(...conds)).limit(1);
  }

  createSubcategory(d: typeof subcategories.$inferInsert) {
    return this.db.insert(subcategories).values(d).returning();
  }

  updateSubcategory(id: string, d: Partial<typeof subcategories.$inferInsert>) {
    return this.db
      .update(subcategories)
      .set({ ...d, updatedAt: new Date() })
      .where(eq(subcategories.id, id))
      .returning();
  }

  softDeleteSubcategory(id: string) {
    return this.db
      .update(subcategories)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(eq(subcategories.id, id))
      .returning();
  }

  findCategoryBySlugExcluding(slug: string, excludeId?: string) {
    const conds = [eq(categories.slug, slug), isNull(categories.deletedAt)];
    if (excludeId) conds.push(sql`${categories.id} != ${excludeId}`);
    return this.db.select().from(categories).where(and(...conds)).limit(1);
  }

  async reorderCategories(items: Array<{ id: string; sortOrder: number }>) {
    for (const item of items) {
      await this.db
        .update(categories)
        .set({ sortOrder: item.sortOrder, updatedAt: new Date() })
        .where(and(eq(categories.id, item.id), isNull(categories.deletedAt)));
    }
  }

  listCategoriesWithCounts(limit = 8) {
    return this.db
      .select({
        id: categories.id,
        name: categories.name,
        slug: categories.slug,
        description: categories.description,
        imageUrl: categories.imageUrl,
        productCount: sql<number>`cast(count(${products.id}) as int)`,
      })
      .from(categories)
      .leftJoin(
        products,
        and(eq(products.categoryId, categories.id), isNull(products.deletedAt), eq(products.isActive, true)),
      )
      .where(and(isNull(categories.deletedAt), eq(categories.isActive, true)))
      .groupBy(categories.id)
      .orderBy(asc(categories.sortOrder))
      .limit(limit);
  }

  listCollections(limit = 12) {
    return this.db
      .select()
      .from(collections)
      .where(and(isNull(collections.deletedAt), eq(collections.isActive, true)))
      .orderBy(asc(collections.sortOrder))
      .limit(limit);
  }

  findCollectionBySlug(slug: string) {
    return this.db
      .select()
      .from(collections)
      .where(and(eq(collections.slug, slug), isNull(collections.deletedAt), eq(collections.isActive, true)))
      .limit(1);
  }

  findCollectionById(id: string) {
    return this.db.select().from(collections).where(and(eq(collections.id, id), isNull(collections.deletedAt))).limit(1);
  }

  listAllCollections(filters?: { q?: string; limit?: number }) {
    const conds = [isNull(collections.deletedAt)];
    if (filters?.q) conds.push(ilike(collections.name, `%${filters.q}%`));
    return this.db
      .select({
        id: collections.id,
        name: collections.name,
        slug: collections.slug,
        description: collections.description,
        imageUrl: collections.imageUrl,
        collectionType: collections.collectionType,
        rules: collections.rules,
        isActive: collections.isActive,
        sortOrder: collections.sortOrder,
        productCount: sql<number>`cast(count(${collectionProducts.id}) as int)`,
      })
      .from(collections)
      .leftJoin(collectionProducts, eq(collectionProducts.collectionId, collections.id))
      .where(and(...conds))
      .groupBy(collections.id)
      .orderBy(asc(collections.sortOrder))
      .limit(filters?.limit ?? 50);
  }

  createCollection(data: typeof collections.$inferInsert) {
    return this.db.insert(collections).values(data).returning();
  }

  updateCollection(id: string, data: Partial<typeof collections.$inferInsert>) {
    return this.db.update(collections).set({ ...data, updatedAt: new Date() }).where(eq(collections.id, id)).returning();
  }

  softDeleteCollection(id: string) {
    return this.db.update(collections).set({ deletedAt: new Date() }).where(eq(collections.id, id));
  }

  setCollectionProducts(collectionId: string, items: Array<{ productId: string; sortOrder: number }>) {
    return this.db.transaction(async (tx) => {
      await tx.delete(collectionProducts).where(eq(collectionProducts.collectionId, collectionId));
      if (items.length) {
        await tx.insert(collectionProducts).values(
          items.map((item) => ({ collectionId, productId: item.productId, sortOrder: item.sortOrder })),
        );
      }
    });
  }

  findAgeDimension(slug: string) {
    return this.db
      .select()
      .from(discoveryDimensions)
      .where(and(eq(discoveryDimensions.type, 'age'), eq(discoveryDimensions.slug, slug)))
      .limit(1);
  }

  findExploreCanonicalForCategory(categorySlug: string) {
    return this.db
      .select({
        canonicalPath: discoveryDimensions.canonicalPath,
        type: discoveryDimensions.type,
        slug: discoveryDimensions.slug,
      })
      .from(discoveryDimensions)
      .where(
        and(
          eq(discoveryDimensions.isActive, true),
          sql`(${discoveryDimensions.slug} = ${categorySlug} OR ${discoveryDimensions.metadata}->>'categorySlug' = ${categorySlug})`,
        ),
      )
      .limit(1);
  }

  listProductIdsByDimension(type: string, slug: string) {
    return this.db
      .select({ productId: discoveryDimensionProducts.productId })
      .from(discoveryDimensionProducts)
      .innerJoin(discoveryDimensions, eq(discoveryDimensions.id, discoveryDimensionProducts.dimensionId))
      .where(and(eq(discoveryDimensions.type, type), eq(discoveryDimensions.slug, slug)));
  }

  listCollectionProductIds(collectionId: string, limit = 12) {
    return this.db
      .select({ productId: collectionProducts.productId })
      .from(collectionProducts)
      .where(eq(collectionProducts.collectionId, collectionId))
      .orderBy(asc(collectionProducts.sortOrder))
      .limit(limit);
  }

  /**
   * Every curated member, in curated order — no limit.
   *
   * The admin editor needs the complete list: its product picker posts the
   * whole membership back (setCollectionProducts deletes then re-inserts), so
   * a truncated read would silently drop every member past the cut.
   */
  listAllCollectionProductIds(collectionId: string) {
    return this.db
      .select({ productId: collectionProducts.productId, sortOrder: collectionProducts.sortOrder })
      .from(collectionProducts)
      .where(eq(collectionProducts.collectionId, collectionId))
      .orderBy(asc(collectionProducts.sortOrder));
  }
  findCategory(id: string) { return this.db.select().from(categories).where(and(eq(categories.id, id), isNull(categories.deletedAt))).limit(1); }
  // Public slug lookups are case-insensitive: URLs are normalised to lowercase by the
  // storefront middleware, while some stored slugs (e.g. "Festival-toys") carry capitals.
  findCategoryBySlug(slug: string) { return this.db.select().from(categories).where(and(sql`lower(${categories.slug}) = lower(${slug})`, isNull(categories.deletedAt))).limit(1); }
  listSubcategories(categoryId: string) {
    return this.db
      .select()
      .from(subcategories)
      .where(and(eq(subcategories.categoryId, categoryId), isNull(subcategories.deletedAt), eq(subcategories.isActive, true)))
      .orderBy(asc(subcategories.sortOrder));
  }
  createCategory(d: typeof categories.$inferInsert) { return this.db.insert(categories).values(d).returning(); }
  updateCategory(id: string, d: Partial<typeof categories.$inferInsert>) { return this.db.update(categories).set({ ...d, updatedAt: new Date() }).where(eq(categories.id, id)).returning(); }
  softDeleteCategory(id: string) { return this.db.update(categories).set({ deletedAt: new Date() }).where(eq(categories.id, id)); }

  listBrands() {
    return this.db
      .select()
      .from(brands)
      .where(and(isNull(brands.deletedAt), eq(brands.isActive, true)))
      .orderBy(asc(brands.sortOrder), asc(brands.name));
  }

  listBrandsAdmin(q?: string) {
    const conds = [isNull(brands.deletedAt)];
    if (q?.trim()) conds.push(ilike(brands.name, `%${q.trim()}%`));

    const productCounts = this.db
      .select({
        brandId: products.brandId,
        count: sql<number>`count(*)::int`.as('product_count'),
      })
      .from(products)
      .where(and(isNull(products.deletedAt), sql`${products.brandId} is not null`))
      .groupBy(products.brandId)
      .as('brand_product_counts');

    return this.db
      .select({
        id: brands.id,
        name: brands.name,
        slug: brands.slug,
        description: brands.description,
        logoUrl: brands.logoUrl,
        websiteUrl: brands.websiteUrl,
        sortOrder: brands.sortOrder,
        isActive: brands.isActive,
        metaTitle: brands.metaTitle,
        metaDescription: brands.metaDescription,
        updatedAt: brands.updatedAt,
        productCount: sql<number>`coalesce(${productCounts.count}, 0)::int`,
      })
      .from(brands)
      .leftJoin(productCounts, eq(brands.id, productCounts.brandId))
      .where(and(...conds))
      .orderBy(asc(brands.sortOrder), asc(brands.name));
  }

  async getBrandAdmin(id: string) {
    const productCounts = this.db
      .select({
        brandId: products.brandId,
        count: sql<number>`count(*)::int`.as('product_count'),
      })
      .from(products)
      .where(and(isNull(products.deletedAt), sql`${products.brandId} is not null`))
      .groupBy(products.brandId)
      .as('brand_product_counts');

    const [row] = await this.db
      .select({
        id: brands.id,
        name: brands.name,
        slug: brands.slug,
        description: brands.description,
        logoUrl: brands.logoUrl,
        logoDarkUrl: brands.logoDarkUrl,
        logoLightUrl: brands.logoLightUrl,
        bannerUrl: brands.bannerUrl,
        brandColor: brands.brandColor,
        categoryBadge: brands.categoryBadge,
        isOfficialPartner: brands.isOfficialPartner,
        showOnHomepage: brands.showOnHomepage,
        websiteUrl: brands.websiteUrl,
        sortOrder: brands.sortOrder,
        isActive: brands.isActive,
        metaTitle: brands.metaTitle,
        metaDescription: brands.metaDescription,
        updatedAt: brands.updatedAt,
        productCount: sql<number>`coalesce(${productCounts.count}, 0)::int`,
      })
      .from(brands)
      .leftJoin(productCounts, eq(brands.id, productCounts.brandId))
      .where(and(eq(brands.id, id), isNull(brands.deletedAt)))
      .limit(1);
    return row ?? null;
  }

  findBrand(id: string) {
    return this.db.select().from(brands).where(and(eq(brands.id, id), isNull(brands.deletedAt))).limit(1);
  }

  findBrandBySlug(slug: string) {
    return this.db
      .select()
      .from(brands)
      .where(and(sql`lower(${brands.slug}) = lower(${slug})`, isNull(brands.deletedAt), eq(brands.isActive, true)))
      .limit(1);
  }

  createBrand(d: typeof brands.$inferInsert) {
    return this.db.insert(brands).values(d).returning();
  }

  updateBrand(id: string, d: Partial<typeof brands.$inferInsert>) {
    return this.db.update(brands).set({ ...d, updatedAt: new Date() }).where(eq(brands.id, id)).returning();
  }

  softDeleteBrand(id: string) {
    return this.db.update(brands).set({ deletedAt: new Date() }).where(eq(brands.id, id));
  }

  async reorderBrands(items: Array<{ id: string; sortOrder: number }>) {
    for (const item of items) {
      await this.db
        .update(brands)
        .set({ sortOrder: item.sortOrder, updatedAt: new Date() })
        .where(and(eq(brands.id, item.id), isNull(brands.deletedAt)));
    }
  }

  /**
   * `discount` and `rating` are both offered by the storefront's shared sort
   * vocabulary (apps/web/lib/product-sort.ts) and were both falling through to
   * the `newest` default here, so picking either on the PLP, on search or on a
   * collection reordered nothing at all.
   *
   * `rating` sorts NULLS LAST: a product nobody has reviewed has no rating, and
   * Postgres sorts NULLs first on DESC, which would have put the unrated
   * products at the top of "Customer Rating".
   */
  /**
   * Relevance for the Postgres search path (the only one in production —
   * Meilisearch is disabled; see textSearchCond). Without it, `/search?q=car`
   * matched on `ILIKE '%car%'` and was then sorted newest-first, so keychains
   * that merely carry a "car" keyword outranked every actual car.
   *
   *   0  the name contains the term as a whole word (car, cars)
   *   1  the name contains it anywhere (racecar, card)
   *   2  only a search keyword / synonym matched
   *
   * Ties keep the default order. Fresh SQL each call (see discountExpr).
   */
  private relevanceRank(q: string) {
    const term = q.trim().toLowerCase();
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const stem = escaped.replace(/s$/, '');
    const wholeWord = `\\m(${escaped}|${stem}s?)\\M`;
    return sql`case
      when ${products.name} ~* ${wholeWord} then 0
      when ${products.name} ilike ${`%${term}%`} then 1
      else 2
    end`;
  }

  private productOrder(sort?: string) {
    if (sort === 'price_asc') return asc(products.basePrice);
    if (sort === 'price_desc') return desc(products.basePrice);
    if (sort === 'popular') return desc(products.viewCount);
    if (sort === 'discount') return desc(this.discountExpr());
    if (sort === 'rating') return sql`${products.averageRating} DESC NULLS LAST`;
    return desc(products.createdAt);
  }

  /**
   * Discount filter uses labeled buckets from the FilterSidebar UI ("Upto 10%",
   * "10% - 20%", ... "More than 40%"), not a simple >= threshold. Computed from
   * basePrice vs compareAtPrice — same formula used in mapToSearchViews for the
   * displayed discountPercent, so filter results match what's shown on cards.
   */
  private discountBucketRange(bucket: string): { min: number; max: number | null } | null {
    switch (bucket) {
      case '10': return { min: 0, max: 10 };
      case '20': return { min: 10, max: 20 };
      case '30': return { min: 20, max: 30 };
      case '40': return { min: 30, max: 40 };
      case '40plus': return { min: 40, max: null };
      default: return null;
    }
  }

  /** Fresh SQL chunk each call — never reuse one nested `sql` instance across
   *  multiple comparator calls or template interpolations in the same query
   *  (a shared instance combined with other and()-ed conditions was observed
   *  to silently drop unrelated conditions in the compiled WHERE clause).
   *
   *  The expression is wrapped in ROUND() to match the integer `discountPercent`
   *  that mapToSearchViews sends to the storefront (Math.round in JS ≈ ROUND in
   *  Postgres for positive values). Without rounding, a 20.2 % raw discount
   *  satisfied `gt(rawExpr, 20)` and appeared in the "20–30 %" filter bucket
   *  while displaying "20 % OFF" on the card — the UX mismatch the user saw.
   *  With ROUND(), a product whose badge reads "20 % OFF" lands in the "10–20 %"
   *  bucket, consistent with what the shopper sees. */
  private discountExpr() {
    return sql<number>`ROUND((CASE WHEN ${products.compareAtPrice} IS NOT NULL AND ${products.compareAtPrice} > ${products.basePrice} THEN ((${products.compareAtPrice} - ${products.basePrice}) / ${products.compareAtPrice} * 100) ELSE 0 END))`;
  }

  /**
   * `discount >= n`. Built from the same ROUND()-ed expression the bucketed
   * facet uses, so a rule-driven "20% or more" collection and the PLP's
   * "20–30%" facet can never disagree about a product's discount.
   */
  private minDiscountConds(min: number | undefined) {
    if (min === undefined || !Number.isFinite(min) || min <= 0) return [];
    return [gte(this.discountExpr(), min)];
  }

  private discountFilterConds(bucket: string | undefined) {
    if (!bucket) return [];
    const range = this.discountBucketRange(bucket);
    if (!range) return [];
    const conds = [gt(this.discountExpr(), range.min)];
    if (range.max !== null) conds.push(lte(this.discountExpr(), range.max));
    return conds;
  }

  /**
   * Age band membership.
   *
   * Operators assign age groups in the wizard's Discovery step, which writes
   * discovery_dimension_products rows for dimensions of type 'age'. Those
   * memberships are the source of truth: a product curated into "3–5 Years"
   * matches that band, full stop. products.age_min/age_max (months) is kept in
   * sync from the memberships on save and backfilled by migration 0074, and is
   * consulted only for products that carry NO age membership at all (imports,
   * feeds) — so a product can never match a band its operator did not choose,
   * and a product with no age data matches nothing.
   */
  private ageBandCond(ageSlug: string | undefined, ageMinMonths: number, ageMaxMonths: number) {
    const rangeOverlap = and(
      or(isNotNull(products.ageMin), isNotNull(products.ageMax)),
      or(isNull(products.ageMin), lte(products.ageMin, ageMaxMonths)),
      or(isNull(products.ageMax), gte(products.ageMax, ageMinMonths)),
    )!;
    if (!ageSlug) return rangeOverlap;
    const memberOfBand = sql`EXISTS (
      SELECT 1 FROM ${discoveryDimensionProducts} dp
      JOIN ${discoveryDimensions} d ON d.id = dp.dimension_id
      WHERE dp.product_id = ${products.id}
        AND d.type = 'age'
        AND d.slug = ${ageSlug}
    )`;
    const hasAnyAgeMembership = sql`EXISTS (
      SELECT 1 FROM ${discoveryDimensionProducts} dp
      JOIN ${discoveryDimensions} d ON d.id = dp.dimension_id
      WHERE dp.product_id = ${products.id}
        AND d.type = 'age'
    )`;
    return or(memberOfBand, and(sql`NOT ${hasAnyAgeMembership}`, rangeOverlap))!;
  }

  /** True when the product has at least one active variant with available stock. */
  private inStockCond() {
    return sql`EXISTS (
      SELECT 1 FROM ${productVariants}
      LEFT JOIN ${inventory} ON ${inventory.variantId} = ${productVariants.id}
      WHERE ${productVariants.productId} = ${products.id}
        AND ${productVariants.deletedAt} IS NULL
        AND COALESCE(${inventory.quantity} - ${inventory.reservedQuantity}, 0) > 0
    )`;
  }

  listProducts(filters: {
    categoryId?: string;
    subcategoryId?: string;
    brandId?: string;
    minPrice?: number;
    maxPrice?: number;
    q?: string;
    sort?: string;
    featured?: boolean;
    limit: number;
    offset: number;
    productIds?: string[];
    ageSlug?: string;
    ageMinMonths?: number;
    ageMaxMonths?: number;
    includeInactive?: boolean;
    discountBucket?: string;
    /**
     * Open-ended discount floor (`discount >= n`), as opposed to the bucketed
     * `discountBucket` the PLP facet uses. Rule-driven collections ("Offers",
     * "Clearance") need "20% or more", which no single bucket expresses.
     */
    minDiscountPercent?: number;
    inStockOnly?: boolean;
  }) {
    const conds = [isNull(products.deletedAt)];
    if (!filters.includeInactive) conds.push(eq(products.isActive, true));
    if (filters.categoryId) conds.push(eq(products.categoryId, filters.categoryId));
    if (filters.subcategoryId) conds.push(eq(products.subcategoryId, filters.subcategoryId));
    if (filters.brandId) conds.push(eq(products.brandId, filters.brandId));
    if (filters.minPrice !== undefined) conds.push(gte(products.basePrice, String(filters.minPrice)));
    if (filters.maxPrice !== undefined) conds.push(lte(products.basePrice, String(filters.maxPrice)));
    if (filters.q) conds.push(this.textSearchCond(filters.q));
    if (filters.featured) conds.push(eq(products.isFeatured, true));
    if (filters.productIds?.length) conds.push(inArray(products.id, filters.productIds));
    if (filters.ageMinMonths !== undefined && filters.ageMaxMonths !== undefined) {
      conds.push(this.ageBandCond(filters.ageSlug, filters.ageMinMonths, filters.ageMaxMonths));
    }
    conds.push(...this.discountFilterConds(filters.discountBucket));
    conds.push(...this.minDiscountConds(filters.minDiscountPercent));
    if (filters.inStockOnly) conds.push(this.inStockCond());
    return this.db
      .select(PRODUCT_CARD_COLUMNS)
      .from(products)
      .where(and(...conds))
      .orderBy(
        ...(filters.q?.trim() && (!filters.sort || filters.sort === 'relevance')
          ? [this.relevanceRank(filters.q), this.productOrder()]
          : [this.productOrder(filters.sort)]),
        // Ties (same price, same view count, same second) must come out in the
        // same order on every page, or a product can appear on two pages of a
        // listing and another on none.
        asc(products.id),
      )
      .limit(filters.limit)
      .offset(filters.offset);
  }

  /**
   * Free-text match used by the Postgres search path (`/products?q=`, and
   * `/search` whenever Meilisearch is disabled — which it is in production,
   * see /v1/search/health). Matches the product name OR any admin-entered
   * search keyword / synonym from product_search_meta. Without the second
   * half, the wizard's "Search keywords" field had no customer-facing effect
   * at all on the live site: keywords were only ever read by the Meili
   * indexer. Hidden keywords are deliberately included (that is what they are
   * for); `boost` still only affects Meili ranking.
   */
  private textSearchCond(q: string) {
    // Every word must match somewhere — name, admin keywords/synonyms, or the
    // product's category/subcategory name — rather than the whole phrase
    // having to appear verbatim in the name. Matching the phrase is why
    // "rc cars" (name "RC Car"), "board games" (a subcategory) and "outdoor"
    // (a category) were three of the most frequent zero-result searches.
    // A trailing "s" is dropped so plural and singular find each other.
    const words = q
      .toLowerCase()
      .split(/\s+/)
      .map((w) => w.replace(/[%_\\]/g, ''))
      .filter(Boolean)
      .slice(0, 6)
      .map((w) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w));
    if (!words.length) return sql`true`;
    const perWord = words.map((w) => {
      const pattern = `%${w}%`;
      return sql`(
        ${ilike(products.name, pattern)}
        or exists (
          select 1 from ${productSearchMeta} psm
          where psm.product_id = ${products.id}
            and (
              psm.keywords::text ilike ${pattern}
              or psm.synonyms::text ilike ${pattern}
              or psm.hidden_keywords::text ilike ${pattern}
            )
        )
        or exists (select 1 from ${categories} c where c.id = ${products.categoryId} and c.name ilike ${pattern})
        or exists (select 1 from ${subcategories} s where s.id = ${products.subcategoryId} and s.name ilike ${pattern})
      )`;
    });
    return sql`(${sql.join(perWord, sql` and `)})`;
  }

  countProducts(filters: {
    categoryId?: string;
    subcategoryId?: string;
    brandId?: string;
    q?: string;
    featured?: boolean;
    minPrice?: number;
    maxPrice?: number;
    productIds?: string[];
    ageSlug?: string;
    ageMinMonths?: number;
    ageMaxMonths?: number;
    includeInactive?: boolean;
    discountBucket?: string;
    /** See listProducts — kept in step so counts match the rows returned. */
    minDiscountPercent?: number;
    inStockOnly?: boolean;
  }) {
    const conds = [isNull(products.deletedAt)];
    if (!filters.includeInactive) conds.push(eq(products.isActive, true));
    if (filters.categoryId) conds.push(eq(products.categoryId, filters.categoryId));
    if (filters.subcategoryId) conds.push(eq(products.subcategoryId, filters.subcategoryId));
    if (filters.brandId) conds.push(eq(products.brandId, filters.brandId));
    if (filters.q) conds.push(this.textSearchCond(filters.q));
    if (filters.featured) conds.push(eq(products.isFeatured, true));
    if (filters.minPrice !== undefined) conds.push(gte(products.basePrice, String(filters.minPrice)));
    if (filters.maxPrice !== undefined) conds.push(lte(products.basePrice, String(filters.maxPrice)));
    if (filters.productIds?.length) conds.push(inArray(products.id, filters.productIds));
    if (filters.ageMinMonths !== undefined && filters.ageMaxMonths !== undefined) {
      conds.push(this.ageBandCond(filters.ageSlug, filters.ageMinMonths, filters.ageMaxMonths));
    }
    conds.push(...this.discountFilterConds(filters.discountBucket));
    conds.push(...this.minDiscountConds(filters.minDiscountPercent));
    if (filters.inStockOnly) conds.push(this.inStockCond());
    return this.db.select({ count: sql<number>`count(*)` }).from(products).where(and(...conds));
  }

  async mapToProductListItems(
    rows: Array<{
      id: string;
      name: string;
      slug: string;
      basePrice: string;
      compareAtPrice: string | null;
      isFeatured: boolean;
      brandId: string | null;
    }>,
  ) {
    const views = await this.mapToSearchViews(rows);
    /** @deprecated bridge — prefer mapToSearchViews / mapToCardViews */
    return views.map((v) => ({
      id: v.id,
      name: v.name,
      slug: v.slug,
      basePrice: v.pricing.sellingPrice,
      compareAtPrice: v.pricing.compareAtPrice,
      imageUrl: v.thumbnailUrl,
      brandName: v.brand?.name ?? null,
      isFeatured: v.flags.featured || v.flags.bestSeller,
    }));
  }

  /** Phase 2 — SearchView / CardView projections for PLP, rails, search hydrate */
  async mapToSearchViews(
    rows: Array<{
      id: string;
      name: string;
      slug: string;
      basePrice: string;
      compareAtPrice: string | null;
      isFeatured: boolean;
      brandId: string | null;
      categoryId?: string | null;
      averageRating?: string | null;
      reviewCount?: number | null;
      ageMin?: number | null;
      ageMax?: number | null;
      updatedAt?: Date | string | null;
    }>,
  ) {
    if (!rows.length) return [] as import('@repo/types').SearchView[];
    const ids = rows.map((r) => r.id);
    const brandIds = [...new Set(rows.map((r) => r.brandId).filter(Boolean))] as string[];
    const categoryIds = [...new Set(rows.map((r) => r.categoryId).filter(Boolean))] as string[];
    const [mediaByProduct, brandRows, categoryRows, variantRows, bestSellers] = await Promise.all([
      this.mediaResolver.resolveMedia(ids),
      brandIds.length
        ? this.db
            .select({ id: brands.id, name: brands.name, slug: brands.slug })
            .from(brands)
            .where(inArray(brands.id, brandIds))
        : Promise.resolve([]),
      categoryIds.length
        ? this.db
            .select({ id: categories.id, name: categories.name, slug: categories.slug })
            .from(categories)
            .where(inArray(categories.id, categoryIds))
        : Promise.resolve([]),
      this.db
        .select({
          productId: productVariants.productId,
          id: productVariants.id,
          availableQty: sql<number>`COALESCE(${inventory.quantity} - ${inventory.reservedQuantity}, 0)`.as('available_qty'),
          mpn: productVariants.mpn,
          barcode: productVariants.barcode,
          isDefault: productVariants.isDefault,
        })
        .from(productVariants)
        .leftJoin(inventory, eq(inventory.variantId, productVariants.id))
        .where(and(inArray(productVariants.productId, ids), isNull(productVariants.deletedAt))),
      this.bestSellerIds(),
    ]);
    const brandById = new Map(brandRows.map((b) => [b.id, b]));
    const categoryById = new Map(categoryRows.map((c) => [c.id, c]));
    const inStockProducts = new Set(
      variantRows.filter((v) => v.availableQty > 0).map((v) => v.productId),
    );
    // Prefer the default variant's identifiers; fall back to the first variant found.
    const identifiersByProduct = new Map<string, { mpn: string | null; barcode: string | null }>();
    for (const v of variantRows) {
      const existing = identifiersByProduct.get(v.productId);
      if (!existing || v.isDefault) {
        identifiersByProduct.set(v.productId, { mpn: v.mpn, barcode: v.barcode });
      }
    }

    return rows.map((p) => {
      const brand = p.brandId ? brandById.get(p.brandId) : undefined;
      const category = p.categoryId ? categoryById.get(p.categoryId) : undefined;
      const compare = p.compareAtPrice;
      const price = p.basePrice;
      const discount =
        compare && Number(compare) > Number(price)
          ? Math.round(((Number(compare) - Number(price)) / Number(compare)) * 100)
          : null;
      return {
        id: p.id,
        slug: p.slug,
        name: p.name,
        brand: brand ? { id: brand.id, name: brand.name, slug: brand.slug } : null,
        category: category
          ? { id: category.id, name: category.name, slug: category.slug }
          : { id: p.categoryId ?? '', name: 'Category', slug: 'category' },
        thumbnailUrl: mediaByProduct.get(p.id)?.thumbnail ?? null,
        thumbnail: cardThumbnail(
          mediaByProduct.get(p.id)?.thumbnailVariants ?? {},
          mediaByProduct.get(p.id)?.thumbnailBlurHash ?? null,
        ),
        pricing: {
          sellingPrice: price,
          mrp: compare,
          compareAtPrice: compare,
          currency: 'INR' as const,
          discountPercent: discount,
        },
        inStock: inStockProducts.has(p.id),
        flags: {
          featured: p.isFeatured,
          trending: false,
          newArrival: false,
          bestSeller: bestSellers.has(p.id),
          recommended: false,
        },
        averageRating: p.averageRating != null ? Number(p.averageRating) : null,
        reviewCount: p.reviewCount ?? 0,
        ageMin: p.ageMin ?? null,
        ageMax: p.ageMax ?? null,
        updatedAt: p.updatedAt
          ? (p.updatedAt instanceof Date ? p.updatedAt.toISOString() : String(p.updatedAt))
          : null,
        // Default (or first) variant's manufacturer part number / barcode, if set.
        // `barcode` is a free-form field, not guaranteed to be a valid GTIN — callers
        // that need a GTIN specifically (e.g. the Merchant feed) must validate its format.
        mpn: identifiersByProduct.get(p.id)?.mpn ?? null,
        barcode: identifiersByProduct.get(p.id)?.barcode ?? null,
      };
    });
  }

  async mapToCardViews(
    rows: Array<{
      id: string;
      name: string;
      slug: string;
      basePrice: string;
      compareAtPrice: string | null;
      isFeatured: boolean;
      brandId: string | null;
      categoryId?: string | null;
      averageRating?: string | null;
      reviewCount?: number | null;
      ageMin?: number | null;
      ageMax?: number | null;
    }>,
  ) {
    const search = await this.mapToSearchViews(rows);
    return search.map((s) => ({
      id: s.id,
      slug: s.slug,
      name: s.name,
      brand: s.brand,
      thumbnailUrl: s.thumbnailUrl,
      thumbnail: s.thumbnail ?? null,
      pricing: s.pricing,
      inStock: s.inStock,
      flags: s.flags,
      averageRating: s.averageRating,
      reviewCount: s.reviewCount,
    }));
  }

  findProduct(id: string) { return this.db.select().from(products).where(and(eq(products.id, id), isNull(products.deletedAt))).limit(1); }
  findProductBySlug(slug: string) { return this.db.select().from(products).where(and(sql`lower(${products.slug}) = lower(${slug})`, isNull(products.deletedAt))).limit(1); }
  createProduct(d: typeof products.$inferInsert) { return this.db.insert(products).values(d).returning(); }
  updateProduct(id: string, d: Partial<typeof products.$inferInsert>) { return this.db.update(products).set({ ...d, updatedAt: new Date() }).where(eq(products.id, id)).returning(); }
  softDeleteProduct(id: string) { return this.db.update(products).set({ deletedAt: new Date() }).where(eq(products.id, id)); }

  getVariants(productId: string) {
    return this.db
      .select()
      .from(productVariants)
      .where(and(eq(productVariants.productId, productId), isNull(productVariants.deletedAt)));
  }
  getImages(productId: string) { return this.db.select().from(productImages).where(eq(productImages.productId, productId)).orderBy(asc(productImages.sortOrder)); }
  createVariant(d: typeof productVariants.$inferInsert) { return this.db.insert(productVariants).values(d).returning(); }
  updateVariant(id: string, d: Partial<typeof productVariants.$inferInsert>) {
    return this.db.update(productVariants).set({ ...d, updatedAt: new Date() }).where(eq(productVariants.id, id)).returning();
  }

  async variantHasOrders(variantId: string) {
    const rows = await this.db
      .select({ id: orderItems.id })
      .from(orderItems)
      .where(eq(orderItems.variantId, variantId))
      .limit(1);
    return rows.length > 0;
  }

  /** Includes soft-deleted products/variants — used for SKU conflict UX. */
  async findVariantBySku(sku: string) {
    const rows = await this.db
      .select({
        variantId: productVariants.id,
        sku: productVariants.sku,
        productId: products.id,
        productName: products.name,
        productSlug: products.slug,
        productDeletedAt: products.deletedAt,
        variantDeletedAt: productVariants.deletedAt,
      })
      .from(productVariants)
      .innerJoin(products, eq(products.id, productVariants.productId))
      .where(eq(productVariants.sku, sku))
      .limit(1);
    return rows[0] ?? null;
  }

  async findVariantByBarcode(barcode: string) {
    const rows = await this.db
      .select({
        variantId: productVariants.id,
        sku: productVariants.sku,
        barcode: productVariants.barcode,
        productId: products.id,
        productName: products.name,
        productSlug: products.slug,
        productDeletedAt: products.deletedAt,
        variantDeletedAt: productVariants.deletedAt,
      })
      .from(productVariants)
      .innerJoin(products, eq(products.id, productVariants.productId))
      .where(eq(productVariants.barcode, barcode))
      .limit(1);
    return rows[0] ?? null;
  }
  deleteImage(id: string) { return this.db.delete(productImages).where(eq(productImages.id, id)).returning(); }

  async ensureDefaultVariantAndInventory(
    productId: string,
    opts?: { price?: unknown; compareAtPrice?: unknown; initialStock?: number },
  ) {
    const [product] = await this.db
      .select({ id: products.id, slug: products.slug, basePrice: products.basePrice, compareAtPrice: products.compareAtPrice })
      .from(products)
      .where(and(eq(products.id, productId), isNull(products.deletedAt)))
      .limit(1);
    if (!product) return null;

    const variants = await this.db
      .select()
      .from(productVariants)
      .where(and(eq(productVariants.productId, productId), isNull(productVariants.deletedAt)));

    let variant = variants.find((v) => v.isDefault) ?? variants[0] ?? null;
    if (!variant) {
      const price = String(opts?.price ?? product.basePrice ?? '0');
      const compareAt =
        opts?.compareAtPrice != null && opts.compareAtPrice !== ''
          ? String(opts.compareAtPrice)
          : product.compareAtPrice
            ? String(product.compareAtPrice)
            : null;
      const baseSku = product.slug.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toUpperCase().slice(0, 80) || 'SKU';
      const sku = `${baseSku}-${Date.now().toString(36).slice(-4)}`.slice(0, 100);
      const [created] = await this.db
        .insert(productVariants)
        .values({
          productId,
          sku,
          price,
          compareAtPrice: compareAt,
          isDefault: true,
          attributes: {},
        } as never)
        .returning();
      variant = created ?? null;
    }

    if (!variant) return null;

    const [inv] = await this.db.select().from(inventory).where(eq(inventory.variantId, variant.id)).limit(1);
    if (!inv) {
      await this.db.insert(inventory).values({
        variantId: variant.id,
        quantity: Math.max(0, Math.floor(opts?.initialStock ?? 0)),
        reservedQuantity: 0,
        lowStockThreshold: 5,
      });
    }

    return { variantId: variant.id, sku: variant.sku };
  }
  createImage(d: typeof productImages.$inferInsert) { return this.db.insert(productImages).values(d).returning(); }
  incrementViewCount(id: string) { return this.db.update(products).set({ viewCount: sql`${products.viewCount} + 1` }).where(eq(products.id, id)); }

  getVideos(productId: string) {
    return this.db.select().from(productVideos).where(eq(productVideos.productId, productId)).orderBy(asc(productVideos.sortOrder));
  }

  getSpecifications(productId: string) {
    return this.db.select().from(productSpecifications).where(eq(productSpecifications.productId, productId)).orderBy(asc(productSpecifications.sortOrder));
  }

  getDocuments(productId: string) {
    return this.db.select().from(productDocuments).where(and(eq(productDocuments.productId, productId), isNull(productDocuments.deletedAt))).orderBy(asc(productDocuments.sortOrder));
  }

  async getVariantInventory(variantIds: string[]) {
    if (!variantIds.length) return new Map<string, { quantity: number; reservedQuantity: number; lowStockThreshold: number }>();
    const rows = await this.db.select().from(inventory).where(inArray(inventory.variantId, variantIds));
    return new Map(rows.map((r) => [r.variantId, { quantity: r.quantity, reservedQuantity: r.reservedQuantity, lowStockThreshold: r.lowStockThreshold }]));
  }

  getRelatedProductIds(productId: string, type: string) {
    return this.db
      .select({ relatedProductId: productRelations.relatedProductId, sortOrder: productRelations.sortOrder })
      .from(productRelations)
      .where(and(eq(productRelations.productId, productId), eq(productRelations.type, type)))
      .orderBy(asc(productRelations.sortOrder));
  }

  async getAllRelatedProductIdsByType(productId: string, types: string[]): Promise<Map<string, string[]>> {
    if (!types.length) return new Map();
    const rows = await this.db
      .select({
        type: productRelations.type,
        relatedProductId: productRelations.relatedProductId,
        sortOrder: productRelations.sortOrder,
      })
      .from(productRelations)
      .where(and(eq(productRelations.productId, productId), inArray(productRelations.type, types)))
      .orderBy(asc(productRelations.sortOrder));
    const grouped = new Map<string, string[]>();
    for (const row of rows) {
      const list = grouped.get(row.type) ?? [];
      list.push(row.relatedProductId);
      grouped.set(row.type, list);
    }
    return grouped;
  }

  getCollectionsForProduct(productId: string) {
    return this.db
      .select({ id: collections.id, name: collections.name, slug: collections.slug })
      .from(collectionProducts)
      .innerJoin(collections, eq(collectionProducts.collectionId, collections.id))
      .where(and(eq(collectionProducts.productId, productId), eq(collections.isActive, true), isNull(collections.deletedAt)));
  }

  async upsertRecentlyViewed(productId: string, userId?: string, guestId?: string) {
    if (!userId && !guestId) return;
    const conds = [eq(recentlyViewed.productId, productId)];
    if (userId) conds.push(eq(recentlyViewed.userId, userId));
    else if (guestId) conds.push(eq(recentlyViewed.guestId, guestId));
    const existing = await this.db.select().from(recentlyViewed).where(and(...conds)).limit(1);
    if (existing[0]) {
      await this.db.update(recentlyViewed).set({ viewedAt: new Date() }).where(eq(recentlyViewed.id, existing[0].id));
    } else {
      await this.db.insert(recentlyViewed).values({ productId, userId: userId ?? null, guestId: guestId ?? null });
    }
  }

  async listRecentlyViewed(excludeProductId: string, userId?: string, guestId?: string, limit = 8) {
    if (!userId && !guestId) return [];
    const conds = [sql`${recentlyViewed.productId} != ${excludeProductId}`];
    if (userId) conds.push(eq(recentlyViewed.userId, userId));
    else if (guestId) conds.push(eq(recentlyViewed.guestId, guestId));
    const rows = await this.db
      .select({ productId: recentlyViewed.productId })
      .from(recentlyViewed)
      .where(and(...conds))
      .orderBy(desc(recentlyViewed.viewedAt))
      .limit(limit);
    return this.hydrateRecentlyViewed(rows.map((r) => r.productId));
  }

  /**
   * Recently-viewed for a visitor, without excluding the product being viewed.
   *
   * The PDP resolves this in parallel with its cached payload, so the current
   * product id is not known yet — the caller filters it out afterwards. Fetches
   * one extra row so removing the current product still leaves a full list.
   */
  async listRecentlyViewedForVisitor(userId?: string, guestId?: string, limit = 9) {
    if (!userId && !guestId) return [];
    const conds = userId ? [eq(recentlyViewed.userId, userId)] : [eq(recentlyViewed.guestId, guestId!)];
    const rows = await this.db
      .select({ productId: recentlyViewed.productId })
      .from(recentlyViewed)
      .where(and(...conds))
      .orderBy(desc(recentlyViewed.viewedAt))
      .limit(limit);
    return this.hydrateRecentlyViewed(rows.map((r) => r.productId));
  }

  private async hydrateRecentlyViewed(productIds: string[]) {
    if (!productIds.length) return [];
    // Explicit projection: mapToSearchViews reads 13 columns, while a bare
    // select() drags description, pdp_content, schema_markup and
    // safety_certifications along with it — and those exceed the inline
    // threshold, so each row also costs a TOAST fetch.
    const productRows = await this.db
      .select(PRODUCT_CARD_COLUMNS)
      .from(products)
      .where(and(inArray(products.id, productIds), eq(products.isActive, true), isNull(products.deletedAt)));
    return this.mapToCardViews(productRows);
  }

  listReviewsByProduct(productId: string, limit = 10, offset = 0, sort: 'newest' | 'helpful' | 'rating_desc' | 'rating_asc' = 'newest') {
    const order = sort === 'rating_desc' ? desc(reviews.rating)
      : sort === 'rating_asc' ? asc(reviews.rating)
      : desc(reviews.createdAt);
    return this.db
      .select({
        id: reviews.id,
        rating: reviews.rating,
        title: reviews.title,
        comment: reviews.comment,
        isVerifiedPurchase: reviews.isVerifiedPurchase,
        createdAt: reviews.createdAt,
        authorName: users.firstName,
      })
      .from(reviews)
      .leftJoin(users, eq(reviews.userId, users.id))
      .where(and(eq(reviews.productId, productId), eq(reviews.status, 'approved'), isNull(reviews.deletedAt)))
      .orderBy(order)
      .limit(limit)
      .offset(offset);
  }

  async getReviewImages(reviewIds: string[]) {
    if (!reviewIds.length) return new Map<string, string[]>();
    const rows = await this.db.select().from(reviewImages).where(inArray(reviewImages.reviewId, reviewIds)).orderBy(asc(reviewImages.sortOrder));
    const map = new Map<string, string[]>();
    for (const row of rows) {
      const list = map.get(row.reviewId) ?? [];
      list.push(row.url);
      map.set(row.reviewId, list);
    }
    return map;
  }

  getReviewBreakdown(productId: string) {
    return this.db
      .select({ rating: reviews.rating, count: sql<number>`count(*)` })
      .from(reviews)
      .where(and(eq(reviews.productId, productId), eq(reviews.status, 'approved'), isNull(reviews.deletedAt)))
      .groupBy(reviews.rating);
  }

  findSimilarProducts(categoryId: string, excludeId: string, limit = 8) {
    return this.db
      .select(PRODUCT_CARD_COLUMNS)
      .from(products)
      .where(and(eq(products.categoryId, categoryId), sql`${products.id} != ${excludeId}`, eq(products.isActive, true), isNull(products.deletedAt)))
      .orderBy(desc(products.viewCount))
      .limit(limit);
  }

  findAgeProgressionProducts(ageMin: number | null, ageMax: number | null, excludeId: string, limit = 8) {
    if (ageMax == null) return Promise.resolve([]);
    const nextMin = ageMax + 1;
    return this.db
      .select(PRODUCT_CARD_COLUMNS)
      .from(products)
      .where(and(
        gte(products.ageMin, nextMin),
        eq(products.isActive, true),
        isNull(products.deletedAt),
        sql`${products.id} != ${excludeId}`,
      ))
      .orderBy(asc(products.ageMin))
      .limit(limit);
  }
}
