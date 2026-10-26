import { Inject, Injectable } from '@nestjs/common';
import {
  brands,
  categories,
  createDatabase,
  discoveryDimensionProducts,
  discoveryDimensions,
  inventory,
  productImages,
  productSearchMeta,
  products,
  productVariants,
  subcategories,
} from '@repo/database';
import { and, asc, eq, gt, inArray, isNull, sql } from 'drizzle-orm';
import { DRIZZLE } from '../../../common/constants';
import { toStringList } from '../text/curated-synonyms';

/** Longest description indexed. Past this it only adds noise words like "kids". */
const DESCRIPTION_CHARS = 1000;

/**
 * The Meilisearch document for one product. Only what search needs to MATCH,
 * FILTER and RANK on — every displayed field (price, stock, image, badges) is
 * re-read from Postgres when results are hydrated, so a lagging index can
 * never show a stale price.
 */
export interface ProductSearchDocument {
  id: string;
  name: string;
  slug: string;
  categoryName: string | null;
  subcategoryName: string | null;
  brandName: string | null;
  keywords: string[];
  synonyms: string[];
  hiddenKeywords: string[];
  shortDescription: string | null;
  description: string | null;
  /** Variant SKUs, MPNs and barcodes — model-number search. */
  skus: string[];
  basePrice: number;
  compareAtPrice: number | null;
  hasDiscount: boolean;
  isActive: boolean;
  isFeatured: boolean;
  inStock: boolean;
  /** 1 in stock, 0 not — a number because custom ranking rules sort numbers. */
  stockRank: number;
  categoryId: string;
  categorySlug: string | null;
  subcategoryId: string | null;
  subcategorySlug: string | null;
  brandId: string | null;
  brandSlug: string | null;
  ageMin: number | null;
  ageMax: number | null;
  dimensionSlugs: string[];
  averageRating: number;
  reviewCount: number;
  popularityScore: number;
  trendingScore: number;
  publishedAt: number | null;
  boost: number;
  imageUrl: string | null;
}

function num(v: string | number | null | undefined): number {
  const n = typeof v === 'number' ? v : v == null ? 0 : parseFloat(v);
  return Number.isFinite(n) ? n : 0;
}

function clean(s: string | null | undefined): string | null {
  const t = s?.replace(/\s+/g, ' ').trim();
  return t ? t : null;
}

/**
 * Builds product search documents in bulk: four queries per batch, whatever
 * the batch size. The previous indexer issued six queries per product,
 * sequentially — ~2,700 round-trips for a 450-product reindex and ~30,000 at
 * the 5,000-product target. Single-product sync goes through the same code
 * path, so the full rebuild and the live sync cannot drift apart.
 */
@Injectable()
export class ProductDocumentBuilder {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() {
    return this.drizzle.db;
  }

  /** Visible product ids after `afterId`, in id order — keyset pagination for full rebuilds. */
  async listVisibleIds(afterId: string | null, limit: number): Promise<string[]> {
    const conds = [eq(products.isActive, true), isNull(products.deletedAt)];
    if (afterId) conds.push(gt(products.id, afterId));
    const rows = await this.db
      .select({ id: products.id })
      .from(products)
      .where(and(...conds))
      .orderBy(asc(products.id))
      .limit(limit);
    return rows.map((r) => r.id);
  }

  /** Visible products under a category (or subcategory) or brand — re-synced when its name changes. */
  async listIdsFor(by: { categoryId?: string; brandId?: string }, limit = 5000): Promise<string[]> {
    const conds = [isNull(products.deletedAt)];
    if (by.categoryId) {
      conds.push(sql`(${products.categoryId} = ${by.categoryId} or ${products.subcategoryId} = ${by.categoryId})`);
    } else if (by.brandId) {
      conds.push(eq(products.brandId, by.brandId));
    } else {
      return [];
    }
    const rows = await this.db.select({ id: products.id }).from(products).where(and(...conds)).limit(limit);
    return rows.map((r) => r.id);
  }

  async countVisible(): Promise<number> {
    const [row] = await this.db
      .select({ n: sql<number>`count(*)::int` })
      .from(products)
      .where(and(eq(products.isActive, true), isNull(products.deletedAt)));
    return Number(row?.n ?? 0);
  }

  /**
   * Documents for the given ids. Ids that are missing, soft-deleted or
   * unpublished come back in `hidden` so the caller deletes them from the index.
   */
  async build(ids: string[]): Promise<{ documents: ProductSearchDocument[]; hidden: string[] }> {
    if (!ids.length) return { documents: [], hidden: [] };

    const rows = await this.db
      .select({
        id: products.id,
        name: products.name,
        slug: products.slug,
        description: products.description,
        shortDescription: products.shortDescription,
        basePrice: products.basePrice,
        compareAtPrice: products.compareAtPrice,
        isActive: products.isActive,
        isFeatured: products.isFeatured,
        deletedAt: products.deletedAt,
        categoryId: products.categoryId,
        subcategoryId: products.subcategoryId,
        brandId: products.brandId,
        ageMin: products.ageMin,
        ageMax: products.ageMax,
        averageRating: products.averageRating,
        reviewCount: products.reviewCount,
        popularityScore: products.popularityScore,
        trendingScore: products.trendingScore,
        publishedAt: products.publishedAt,
        categoryName: categories.name,
        categorySlug: categories.slug,
        subcategoryName: subcategories.name,
        subcategorySlug: subcategories.slug,
        brandName: brands.name,
        brandSlug: brands.slug,
        keywords: productSearchMeta.keywords,
        synonyms: productSearchMeta.synonyms,
        hiddenKeywords: productSearchMeta.hiddenKeywords,
        boost: productSearchMeta.boost,
      })
      .from(products)
      .leftJoin(categories, eq(categories.id, products.categoryId))
      .leftJoin(subcategories, and(eq(subcategories.id, products.subcategoryId), isNull(subcategories.deletedAt)))
      .leftJoin(brands, eq(brands.id, products.brandId))
      .leftJoin(productSearchMeta, eq(productSearchMeta.productId, products.id))
      .where(inArray(products.id, ids));

    const visible = rows.filter((r) => r.isActive && !r.deletedAt);
    const visibleIds = visible.map((r) => r.id);
    const hidden = ids.filter((id) => !visibleIds.includes(id));
    if (!visible.length) return { documents: [], hidden };

    const [variantRows, imageRows, dimensionRows] = await Promise.all([
      this.db
        .select({
          productId: productVariants.productId,
          sku: productVariants.sku,
          mpn: productVariants.mpn,
          barcode: productVariants.barcode,
          available: sql<number>`COALESCE(${inventory.quantity} - ${inventory.reservedQuantity}, 0)`,
        })
        .from(productVariants)
        .leftJoin(inventory, eq(inventory.variantId, productVariants.id))
        .where(and(inArray(productVariants.productId, visibleIds), isNull(productVariants.deletedAt))),
      this.db
        .selectDistinctOn([productImages.productId], {
          productId: productImages.productId,
          url: productImages.url,
        })
        .from(productImages)
        .where(inArray(productImages.productId, visibleIds))
        .orderBy(productImages.productId, asc(productImages.sortOrder), asc(productImages.createdAt)),
      this.db
        .select({
          productId: discoveryDimensionProducts.productId,
          type: discoveryDimensions.type,
          slug: discoveryDimensions.slug,
        })
        .from(discoveryDimensionProducts)
        .innerJoin(discoveryDimensions, eq(discoveryDimensions.id, discoveryDimensionProducts.dimensionId))
        .where(inArray(discoveryDimensionProducts.productId, visibleIds)),
    ]);

    const skus = new Map<string, Set<string>>();
    const stocked = new Set<string>();
    for (const v of variantRows) {
      const set = skus.get(v.productId) ?? new Set<string>();
      for (const code of [v.sku, v.mpn, v.barcode]) if (code?.trim()) set.add(code.trim());
      skus.set(v.productId, set);
      if (Number(v.available) > 0) stocked.add(v.productId);
    }
    const image = new Map(imageRows.map((r) => [r.productId, r.url]));
    const dims = new Map<string, string[]>();
    for (const d of dimensionRows) {
      const list = dims.get(d.productId) ?? [];
      list.push(`${d.type}:${d.slug}`);
      dims.set(d.productId, list);
    }

    const documents = visible.map((p): ProductSearchDocument => {
      const basePrice = num(p.basePrice);
      const compareAt = p.compareAtPrice == null ? null : num(p.compareAtPrice);
      return {
        id: p.id,
        name: p.name.replace(/\s+/g, ' ').trim(),
        slug: p.slug,
        categoryName: clean(p.categoryName),
        subcategoryName: clean(p.subcategoryName),
        brandName: clean(p.brandName),
        keywords: toStringList(p.keywords),
        synonyms: toStringList(p.synonyms),
        hiddenKeywords: toStringList(p.hiddenKeywords),
        shortDescription: clean(p.shortDescription),
        description: clean(p.description)?.slice(0, DESCRIPTION_CHARS) ?? null,
        skus: [...(skus.get(p.id) ?? [])],
        basePrice,
        compareAtPrice: compareAt,
        hasDiscount: compareAt != null && compareAt > basePrice,
        isActive: true,
        isFeatured: p.isFeatured,
        inStock: stocked.has(p.id),
        stockRank: stocked.has(p.id) ? 1 : 0,
        categoryId: p.categoryId,
        categorySlug: p.categorySlug ?? null,
        subcategoryId: p.subcategoryId ?? null,
        subcategorySlug: p.subcategorySlug ?? null,
        brandId: p.brandId ?? null,
        brandSlug: p.brandSlug ?? null,
        ageMin: p.ageMin ?? null,
        ageMax: p.ageMax ?? null,
        dimensionSlugs: dims.get(p.id) ?? [],
        averageRating: num(p.averageRating),
        reviewCount: p.reviewCount ?? 0,
        popularityScore: num(p.popularityScore),
        trendingScore: num(p.trendingScore),
        publishedAt: p.publishedAt ? new Date(p.publishedAt).getTime() : null,
        boost: p.boost ?? 0,
        imageUrl: image.get(p.id) ?? null,
      };
    });
    return { documents, hidden };
  }
}
