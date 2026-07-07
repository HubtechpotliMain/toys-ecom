import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, gte, inArray, isNull, lte, ne, sql } from 'drizzle-orm';
import {
  brands,
  collectionProducts,
  createDatabase,
  orderItems,
  orders,
  productCoPurchases,
  productRelations,
  productSalesDaily,
  products,
  productVariants,
  recentlyViewed,
} from '@repo/database';
import type { RecommendationBlock } from '@repo/types';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class RecommendationsRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  coPurchases(productId: string, limit: number) {
    return this.db
      .select({ productId: productCoPurchases.productB, score: productCoPurchases.pairCount })
      .from(productCoPurchases)
      .where(eq(productCoPurchases.productA, productId))
      .orderBy(desc(productCoPurchases.pairCount))
      .limit(limit);
  }

  manualRelations(productId: string, type: string, limit: number) {
    return this.db
      .select({ relatedId: productRelations.relatedProductId })
      .from(productRelations)
      .where(and(eq(productRelations.productId, productId), eq(productRelations.type, type)))
      .limit(limit);
  }

  async liveCoPurchase(productId: string, limit: number) {
    const rows = await this.db.execute(sql`
      SELECT pv2.product_id AS product_id, COUNT(*)::int AS pair_count
      FROM order_items oi1
      JOIN order_items oi2 ON oi1.order_id = oi2.order_id AND oi1.id < oi2.id
      JOIN product_variants pv1 ON pv1.id = oi1.variant_id
      JOIN product_variants pv2 ON pv2.id = oi2.variant_id
      JOIN orders o ON o.id = oi1.order_id
      WHERE pv1.product_id = ${productId}
        AND pv2.product_id != ${productId}
        AND o.status IN ('confirmed', 'delivered', 'shipped')
      GROUP BY pv2.product_id
      ORDER BY pair_count DESC
      LIMIT ${limit}
    `);
    return (rows as unknown as Array<{ product_id: string; pair_count: number }>).map((r) => ({
      productId: r.product_id,
      score: r.pair_count,
    }));
  }

  similarCategory(productId: string, categoryId: string | null, limit: number) {
    if (!categoryId) return [];
    return this.db
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.categoryId, categoryId), ne(products.id, productId), isNull(products.deletedAt), eq(products.isActive, true)))
      .orderBy(desc(products.viewCount))
      .limit(limit);
  }

  sameBrand(brandId: string | null, excludeId: string, limit: number) {
    if (!brandId) return [];
    return this.db
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.brandId, brandId), ne(products.id, excludeId), isNull(products.deletedAt), eq(products.isActive, true)))
      .orderBy(desc(products.viewCount))
      .limit(limit);
  }

  sameAge(ageMin: number | null, ageMax: number | null, excludeId: string, limit: number) {
    if (ageMin == null || ageMax == null) return [];
    return this.db
      .select({ id: products.id })
      .from(products)
      .where(and(
        ne(products.id, excludeId),
        isNull(products.deletedAt),
        eq(products.isActive, true),
        lte(products.ageMin, ageMax),
        gte(products.ageMax, ageMin),
      ))
      .orderBy(desc(products.viewCount))
      .limit(limit);
  }

  sameCollection(productId: string, limit: number) {
    return this.db.execute(sql`
      SELECT cp2.product_id AS id
      FROM collection_products cp1
      JOIN collection_products cp2 ON cp1.collection_id = cp2.collection_id AND cp1.product_id != cp2.product_id
      WHERE cp1.product_id = ${productId}
      LIMIT ${limit}
    `).then((r) => r as unknown as Array<{ id: string }>);
  }

  priceRange(basePrice: string, excludeId: string, limit: number) {
    const price = parseFloat(basePrice);
    const min = price * 0.8;
    const max = price * 1.2;
    return this.db
      .select({ id: products.id })
      .from(products)
      .where(and(
        ne(products.id, excludeId),
        isNull(products.deletedAt),
        eq(products.isActive, true),
        gte(products.basePrice, String(min)),
        lte(products.basePrice, String(max)),
      ))
      .orderBy(desc(products.viewCount))
      .limit(limit);
  }

  trending(limit: number) {
    return this.db
      .select({ productId: productSalesDaily.productId, units: sql<number>`sum(${productSalesDaily.units})` })
      .from(productSalesDaily)
      .where(gte(productSalesDaily.date, sql`CURRENT_DATE - INTERVAL '7 days'`))
      .groupBy(productSalesDaily.productId)
      .orderBy(desc(sql`sum(${productSalesDaily.units})`))
      .limit(limit);
  }

  bestSellers(limit: number) {
    return this.db
      .select({ productId: productSalesDaily.productId, units: sql<number>`sum(${productSalesDaily.units})` })
      .from(productSalesDaily)
      .where(gte(productSalesDaily.date, sql`CURRENT_DATE - INTERVAL '30 days'`))
      .groupBy(productSalesDaily.productId)
      .orderBy(desc(sql`sum(${productSalesDaily.units})`))
      .limit(limit);
  }

  recentlyViewed(userId: string | undefined, guestId: string | undefined, excludeId: string | undefined, limit: number) {
    const conds = [];
    if (userId) conds.push(eq(recentlyViewed.userId, userId));
    else if (guestId) conds.push(eq(recentlyViewed.guestId, guestId));
    else return [];
    if (excludeId) conds.push(ne(recentlyViewed.productId, excludeId));
    return this.db
      .select({ productId: recentlyViewed.productId })
      .from(recentlyViewed)
      .where(and(...conds))
      .orderBy(desc(recentlyViewed.viewedAt))
      .limit(limit);
  }

  newArrivals(limit: number) {
    return this.db
      .select({ id: products.id })
      .from(products)
      .where(and(isNull(products.deletedAt), eq(products.isActive, true)))
      .orderBy(desc(products.createdAt))
      .limit(limit);
  }

  featured(limit: number) {
    return this.db
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.isFeatured, true), isNull(products.deletedAt), eq(products.isActive, true)))
      .orderBy(desc(products.viewCount))
      .limit(limit);
  }

  discounted(limit: number) {
    return this.db
      .select({ id: products.id })
      .from(products)
      .where(and(
        isNull(products.deletedAt),
        eq(products.isActive, true),
        sql`${products.compareAtPrice} IS NOT NULL AND ${products.compareAtPrice} > ${products.basePrice}`,
      ))
      .orderBy(desc(products.viewCount))
      .limit(limit);
  }

  findProduct(id: string) {
    return this.db.select().from(products).where(eq(products.id, id)).limit(1);
  }

  async refreshCoPurchases() {
    await this.db.delete(productCoPurchases);
    await this.db.execute(sql`
      INSERT INTO product_co_purchases (product_a, product_b, pair_count, updated_at)
      SELECT pv1.product_id, pv2.product_id, COUNT(*)::int, NOW()
      FROM order_items oi1
      JOIN order_items oi2 ON oi1.order_id = oi2.order_id AND oi1.id < oi2.id
      JOIN product_variants pv1 ON pv1.id = oi1.variant_id
      JOIN product_variants pv2 ON pv2.id = oi2.variant_id
      JOIN orders o ON o.id = oi1.order_id
      WHERE o.status IN ('confirmed', 'delivered', 'shipped')
      GROUP BY pv1.product_id, pv2.product_id
      HAVING COUNT(*) >= 2
      ON CONFLICT (product_a, product_b) DO UPDATE SET pair_count = EXCLUDED.pair_count, updated_at = NOW()
    `);
  }

  async refreshSalesDaily() {
    await this.db.execute(sql`
      INSERT INTO product_sales_daily (product_id, date, units, revenue, views, created_at, updated_at)
      SELECT pv.product_id, DATE(o.created_at), SUM(oi.quantity)::int, SUM(oi.total_price)::numeric, 0, NOW(), NOW()
      FROM order_items oi
      JOIN orders o ON o.id = oi.order_id
      JOIN product_variants pv ON pv.id = oi.variant_id
      WHERE o.status IN ('confirmed', 'delivered', 'shipped')
        AND o.created_at >= CURRENT_DATE - INTERVAL '1 day'
      GROUP BY pv.product_id, DATE(o.created_at)
      ON CONFLICT (product_id, date) DO UPDATE
      SET units = EXCLUDED.units, revenue = EXCLUDED.revenue, updated_at = NOW()
    `);
  }

  bumpDailyView(productId: string) {
    return this.db.execute(sql`
      INSERT INTO product_sales_daily (product_id, date, units, revenue, views, created_at, updated_at)
      VALUES (${productId}, CURRENT_DATE, 0, 0, 1, NOW(), NOW())
      ON CONFLICT (product_id, date) DO UPDATE
      SET views = product_sales_daily.views + 1, updated_at = NOW()
    `);
  }
}
