import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, gte, isNull, lte, ne, sql } from 'drizzle-orm';
import {
  collectionProducts,
  createDatabase,
  orderItems,
  orders,
  productAnalyticsDaily,
  productImages,
  products,
  productVariants,
  stockHistory,
} from '@repo/database';
import type { LeaderboardType, ProductAnalyticsFilter } from '@repo/types';
import { DRIZZLE } from '../../../common/constants';

@Injectable()
export class ProductAnalyticsRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  recordView(productId: string) {
    return this.db.execute(sql`
      INSERT INTO product_analytics_daily (product_id, date, views, unique_visitors, created_at, updated_at)
      VALUES (${productId}, CURRENT_DATE, 1, 1, NOW(), NOW())
      ON CONFLICT (product_id, date) DO UPDATE SET
        views = product_analytics_daily.views + 1,
        unique_visitors = product_analytics_daily.unique_visitors + 1,
        updated_at = NOW()
    `);
  }

  recordAddToCart(productId: string) {
    return this.db.execute(sql`
      INSERT INTO product_analytics_daily (product_id, date, add_to_carts, created_at, updated_at)
      VALUES (${productId}, CURRENT_DATE, 1, NOW(), NOW())
      ON CONFLICT (product_id, date) DO UPDATE SET
        add_to_carts = product_analytics_daily.add_to_carts + 1,
        updated_at = NOW()
    `);
  }

  recordPurchase(productId: string, revenue: number) {
    return this.db.execute(sql`
      INSERT INTO product_analytics_daily (product_id, date, purchases, revenue, created_at, updated_at)
      VALUES (${productId}, CURRENT_DATE, 1, ${revenue}, NOW(), NOW())
      ON CONFLICT (product_id, date) DO UPDATE SET
        purchases = product_analytics_daily.purchases + 1,
        revenue = product_analytics_daily.revenue + ${revenue},
        updated_at = NOW()
    `);
  }

  recordWishlist(productId: string) {
    return this.db.execute(sql`
      INSERT INTO product_analytics_daily (product_id, date, wishlist_adds, created_at, updated_at)
      VALUES (${productId}, CURRENT_DATE, 1, NOW(), NOW())
      ON CONFLICT (product_id, date) DO UPDATE SET
        wishlist_adds = product_analytics_daily.wishlist_adds + 1,
        updated_at = NOW()
    `);
  }

  recordClick(productId: string) {
    return this.db.execute(sql`
      INSERT INTO product_analytics_daily (product_id, date, clicks, created_at, updated_at)
      VALUES (${productId}, CURRENT_DATE, 1, NOW(), NOW())
      ON CONFLICT (product_id, date) DO UPDATE SET
        clicks = product_analytics_daily.clicks + 1,
        updated_at = NOW()
    `);
  }

  recordReturn(productId: string) {
    return this.db.execute(sql`
      INSERT INTO product_analytics_daily (product_id, date, returns, created_at, updated_at)
      VALUES (${productId}, CURRENT_DATE, 1, NOW(), NOW())
      ON CONFLICT (product_id, date) DO UPDATE SET
        returns = product_analytics_daily.returns + 1,
        updated_at = NOW()
    `);
  }

  recordRefund(productId: string) {
    return this.db.execute(sql`
      INSERT INTO product_analytics_daily (product_id, date, refunds, created_at, updated_at)
      VALUES (${productId}, CURRENT_DATE, 1, NOW(), NOW())
      ON CONFLICT (product_id, date) DO UPDATE SET
        refunds = product_analytics_daily.refunds + 1,
        updated_at = NOW()
    `);
  }

  private filterClause(filters: ProductAnalyticsFilter) {
    const parts: ReturnType<typeof sql>[] = [];
    if (filters.brandId) parts.push(sql`p.brand_id = ${filters.brandId}`);
    if (filters.categoryId) parts.push(sql`p.category_id = ${filters.categoryId}`);
    if (filters.collectionId) {
      parts.push(sql`EXISTS (SELECT 1 FROM collection_products cp WHERE cp.product_id = p.id AND cp.collection_id = ${filters.collectionId})`);
    }
    if (filters.ageGroup) {
      const [min, max] = filters.ageGroup.split('-').map(Number);
      if (!Number.isNaN(min) && !Number.isNaN(max)) {
        parts.push(sql`p.age_min <= ${max} AND p.age_max >= ${min}`);
      }
    }
    if (filters.from) parts.push(sql`pad.date >= ${filters.from}::date`);
    if (filters.to) parts.push(sql`pad.date <= ${filters.to}::date`);
    return parts.length ? sql`AND ${sql.join(parts, sql` AND `)}` : sql``;
  }

  async getKpis(filters: ProductAnalyticsFilter) {
    const fc = this.filterClause(filters);
    const rows = await this.db.execute(sql`
      SELECT
        COALESCE(SUM(pad.views), 0)::int AS total_views,
        COALESCE(SUM(pad.unique_visitors), 0)::int AS unique_visitors,
        COALESCE(SUM(pad.clicks), 0)::int AS clicks,
        COALESCE(SUM(pad.add_to_carts), 0)::int AS add_to_carts,
        COALESCE(SUM(pad.wishlist_adds), 0)::int AS wishlist_count,
        COALESCE(SUM(pad.purchases), 0)::int AS purchase_count,
        COALESCE(SUM(pad.revenue), 0)::numeric AS revenue,
        COALESCE(SUM(pad.returns), 0)::int AS returns_count,
        COALESCE(SUM(pad.refunds), 0)::int AS refunds_count,
        COALESCE(AVG(p.average_rating), 0)::float AS average_rating,
        COALESCE(SUM(p.review_count), 0)::int AS review_count,
        COALESCE(AVG(p.trending_score), 0)::float AS trending_score,
        COALESCE(AVG(p.popularity_score), 0)::float AS popularity_score,
        COALESCE(AVG(p.customer_interest_score), 0)::float AS customer_interest_score
      FROM product_analytics_daily pad
      JOIN products p ON p.id = pad.product_id
      WHERE p.deleted_at IS NULL ${fc}
    `);
    const r = (rows as unknown as Array<Record<string, number | string>>)[0] ?? {};
    const views = Number(r.total_views ?? 0);
    const clicks = Number(r.clicks ?? 0);
    const atc = Number(r.add_to_carts ?? 0);
    const purchases = Number(r.purchase_count ?? 0);
    const revenue = Number(r.revenue ?? 0);

    const repeatRows = await this.db.execute(sql`
      SELECT COUNT(*)::int AS repeat_purchases FROM (
        SELECT o.user_id, pv.product_id
        FROM orders o
        JOIN order_items oi ON oi.order_id = o.id
        JOIN product_variants pv ON pv.id = oi.variant_id
        JOIN products p ON p.id = pv.product_id
        WHERE o.status IN ('confirmed', 'delivered', 'shipped') AND o.user_id IS NOT NULL
          AND p.deleted_at IS NULL
        GROUP BY o.user_id, pv.product_id
        HAVING COUNT(DISTINCT o.id) >= 2
      ) t
    `);
    const stockRows = await this.db.execute(sql`
      SELECT COALESCE(SUM(ABS(sh.quantity_change)), 0)::int AS stock_movement
      FROM stock_history sh
      JOIN product_variants pv ON pv.id = sh.variant_id
      JOIN products p ON p.id = pv.product_id
      WHERE p.deleted_at IS NULL
    `);

    return {
      totalViews: views,
      uniqueVisitors: Number(r.unique_visitors ?? 0),
      clickRate: views > 0 ? clicks / views : 0,
      addToCartRate: views > 0 ? atc / views : 0,
      wishlistCount: Number(r.wishlist_count ?? 0),
      purchaseCount: purchases,
      conversionRate: views > 0 ? purchases / views : 0,
      revenue: revenue.toFixed(2),
      averageOrderValue: purchases > 0 ? (revenue / purchases).toFixed(2) : '0.00',
      repeatPurchases: Number((repeatRows as unknown as Array<{ repeat_purchases: number }>)[0]?.repeat_purchases ?? 0),
      returnRate: purchases > 0 ? Number(r.returns_count ?? 0) / purchases : 0,
      refundRate: purchases > 0 ? Number(r.refunds_count ?? 0) / purchases : 0,
      averageRating: Number(r.average_rating ?? 0),
      reviewCount: Number(r.review_count ?? 0),
      stockMovement: Number((stockRows as unknown as Array<{ stock_movement: number }>)[0]?.stock_movement ?? 0),
      inventoryTurnover: purchases > 0 ? Number((stockRows as unknown as Array<{ stock_movement: number }>)[0]?.stock_movement ?? 0) / purchases : 0,
      trendingScore: Number(r.trending_score ?? 0),
      popularityScore: Number(r.popularity_score ?? 0),
      customerInterestScore: Number(r.customer_interest_score ?? 0),
    };
  }

  async getTrend(field: 'revenue' | 'views' | 'purchases' | 'add_to_carts', filters: ProductAnalyticsFilter) {
    const fc = this.filterClause(filters);
    const col = field === 'views' ? 'views' : field === 'purchases' ? 'purchases' : field === 'add_to_carts' ? 'add_to_carts' : 'revenue';
    const rows = await this.db.execute(sql`
      SELECT pad.date::text AS date, COALESCE(SUM(pad.${sql.raw(col)}), 0)::numeric AS value
      FROM product_analytics_daily pad
      JOIN products p ON p.id = pad.product_id
      WHERE p.deleted_at IS NULL ${fc}
      GROUP BY pad.date
      ORDER BY pad.date ASC
      LIMIT 90
    `);
    return (rows as unknown as Array<{ date: string; value: string }>).map((r) => ({
      date: r.date,
      value: Number(r.value),
    }));
  }

  async getInventoryTrend(filters: ProductAnalyticsFilter) {
    const rows = await this.db.execute(sql`
      SELECT DATE(sh.created_at)::text AS date, COALESCE(SUM(ABS(sh.quantity_change)), 0)::int AS value
      FROM stock_history sh
      JOIN product_variants pv ON pv.id = sh.variant_id
      JOIN products p ON p.id = pv.product_id
      WHERE p.deleted_at IS NULL
      GROUP BY DATE(sh.created_at)
      ORDER BY DATE(sh.created_at) ASC
      LIMIT 90
    `);
    return (rows as unknown as Array<{ date: string; value: number }>).map((r) => ({ date: r.date, value: Number(r.value) }));
  }

  async getLeaderboard(type: LeaderboardType, filters: ProductAnalyticsFilter, limit = 20) {
    switch (type) {
      case 'top_selling':
        return this.leaderboardSql(sql`COALESCE(SUM(pad.purchases), 0)`, 'DESC', filters, limit);
      case 'top_viewed':
        return this.leaderboardSql(sql`COALESCE(SUM(pad.views), 0)`, 'DESC', filters, limit);
      case 'least_performing':
        return this.leaderboardSql(sql`COALESCE(SUM(pad.purchases), 0) + COALESCE(SUM(pad.views), 0) * 0.01`, 'ASC', filters, limit);
      case 'fast_moving':
        return this.leaderboardSql(sql`COALESCE(SUM(pad.purchases), 0)`, 'DESC', filters, limit, sql`HAVING COALESCE(SUM(pad.purchases), 0) >= 5`);
      case 'slow_moving':
        return this.leaderboardSql(sql`COALESCE(SUM(pad.views), 0)`, 'DESC', filters, limit, sql`HAVING COALESCE(SUM(pad.purchases), 0) < 2 AND COALESCE(SUM(pad.views), 0) > 10`);
      case 'never_purchased':
        return this.neverPurchased(filters, limit);
      case 'low_ctr':
        return this.lowCtr(filters, limit);
      case 'missing_seo':
        return this.missingField(filters, limit, 'seo');
      case 'missing_images':
        return this.missingField(filters, limit, 'images');
      case 'missing_reviews':
        return this.missingField(filters, limit, 'reviews');
      case 'missing_inventory':
        return this.missingInventory(filters, limit);
      default:
        return [];
    }
  }

  private async leaderboardSql(metric: ReturnType<typeof sql>, order: 'ASC' | 'DESC', filters: ProductAnalyticsFilter, limit: number, having = sql``) {
    const fc = this.filterClause(filters);
    const rows = await this.db.execute(sql`
      SELECT p.id AS product_id, p.name, p.slug,
        (SELECT pi.url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.sort_order LIMIT 1) AS image_url,
        ${metric}::float AS metric_value
      FROM products p
      LEFT JOIN product_analytics_daily pad ON pad.product_id = p.id
      WHERE p.deleted_at IS NULL ${fc}
      GROUP BY p.id, p.name, p.slug
      ${having}
      ORDER BY metric_value ${sql.raw(order)}
      LIMIT ${limit}
    `);
    return (rows as unknown as Array<{ product_id: string; name: string; slug: string; image_url: string | null; metric_value: number }>).map((r) => ({
      productId: r.product_id,
      name: r.name,
      slug: r.slug,
      imageUrl: r.image_url,
      metricValue: Number(r.metric_value),
    }));
  }

  private async neverPurchased(filters: ProductAnalyticsFilter, limit: number) {
    const rows = await this.db
      .select({ id: products.id, name: products.name, slug: products.slug, viewCount: products.viewCount })
      .from(products)
      .where(and(isNull(products.deletedAt), eq(products.isActive, true)))
      .orderBy(desc(products.viewCount))
      .limit(limit);
    return rows.map((r) => ({ productId: r.id, name: r.name, slug: r.slug, imageUrl: null, metricValue: r.viewCount }));
  }

  private async lowCtr(filters: ProductAnalyticsFilter, limit: number) {
    const fc = this.filterClause(filters);
    const rows = await this.db.execute(sql`
      SELECT p.id AS product_id, p.name, p.slug, NULL AS image_url,
        CASE WHEN SUM(pad.views) > 0 THEN SUM(pad.clicks)::float / SUM(pad.views) ELSE 0 END AS metric_value
      FROM products p
      JOIN product_analytics_daily pad ON pad.product_id = p.id
      WHERE p.deleted_at IS NULL ${fc}
      GROUP BY p.id, p.name, p.slug
      HAVING SUM(pad.views) > 20
      ORDER BY metric_value ASC
      LIMIT ${limit}
    `);
    return (rows as unknown as Array<{ product_id: string; name: string; slug: string; image_url: null; metric_value: number }>).map((r) => ({
      productId: r.product_id, name: r.name, slug: r.slug, imageUrl: null, metricValue: Number(r.metric_value),
    }));
  }

  private async missingField(filters: ProductAnalyticsFilter, limit: number, field: 'seo' | 'images' | 'reviews') {
    const conds = [isNull(products.deletedAt)];
    if (field === 'seo') conds.push(sql`(${products.metaTitle} IS NULL OR ${products.metaDescription} IS NULL)` as never);
    if (field === 'reviews') conds.push(eq(products.reviewCount, 0));
    const rows = await this.db.select({ id: products.id, name: products.name, slug: products.slug }).from(products).where(and(...conds)).limit(limit);
    if (field === 'images') {
      const withImages = await this.db.selectDistinct({ productId: productImages.productId }).from(productImages);
      const hasImage = new Set(withImages.map((r) => r.productId));
      return rows.filter((r) => !hasImage.has(r.id)).map((r) => ({ productId: r.id, name: r.name, slug: r.slug, imageUrl: null, metricValue: 0 }));
    }
    return rows.map((r) => ({ productId: r.id, name: r.name, slug: r.slug, imageUrl: null, metricValue: 0 }));
  }

  private async missingInventory(filters: ProductAnalyticsFilter, limit: number) {
    const rows = await this.db.execute(sql`
      SELECT p.id AS product_id, p.name, p.slug, 0 AS metric_value
      FROM products p
      LEFT JOIN product_variants pv ON pv.product_id = p.id
      LEFT JOIN inventory i ON i.variant_id = pv.id
      WHERE p.deleted_at IS NULL AND (i.id IS NULL OR i.quantity_on_hand <= 0)
      GROUP BY p.id, p.name, p.slug
      LIMIT ${limit}
    `);
    return (rows as unknown as Array<{ product_id: string; name: string; slug: string; metric_value: number }>).map((r) => ({
      productId: r.product_id, name: r.name, slug: r.slug, imageUrl: null, metricValue: 0,
    }));
  }

  async refreshProductScores() {
    await this.db.execute(sql`
      UPDATE products p SET
        trending_score = COALESCE(sub.trending, 0),
        popularity_score = COALESCE(sub.popularity, 0),
        customer_interest_score = COALESCE(sub.interest, 0)
        -- updated_at is deliberately NOT touched: these are ranking signals, not content edits, and
        -- bumping it nightly made every product sitemap <lastmod> identical (Google then ignores it).
      FROM (
        SELECT p2.id,
          (COALESCE(SUM(pad.views), 0) * 0.3 + COALESCE(SUM(pad.purchases), 0) * 5 + COALESCE(SUM(pad.wishlist_adds), 0) * 2) AS trending,
          (COALESCE(SUM(pad.purchases), 0) * 10 + COALESCE(p2.view_count, 0) * 0.1) AS popularity,
          (COALESCE(SUM(pad.views), 0) * 0.2 + COALESCE(SUM(pad.add_to_carts), 0) * 3 + COALESCE(SUM(pad.wishlist_adds), 0) * 4) AS interest
        FROM products p2
        LEFT JOIN product_analytics_daily pad ON pad.product_id = p2.id AND pad.date >= CURRENT_DATE - INTERVAL '30 days'
        WHERE p2.deleted_at IS NULL
        GROUP BY p2.id, p2.view_count
      ) sub
      WHERE p.id = sub.id
    `);
  }

  async getProductMetrics(productId: string, filters: ProductAnalyticsFilter) {
    const kpis = await this.getKpis({ ...filters, brandId: undefined, categoryId: undefined });
    const [product] = await this.db.select().from(products).where(eq(products.id, productId)).limit(1);
    if (!product) return null;
    const trends = {
      revenue: await this.getTrend('revenue', { ...filters, brandId: product.brandId ?? undefined, categoryId: product.categoryId ?? undefined }),
      views: await this.getTrend('views', filters),
      orders: await this.getTrend('purchases', filters),
    };
    return { productId, name: product.name, kpis, trends };
  }

  resolveProductIdFromVariant(variantId: string) {
    return this.db.select({ productId: productVariants.productId }).from(productVariants).where(eq(productVariants.id, variantId)).limit(1);
  }

  async getOrderProductPurchases(orderId: string) {
    const rows = await this.db.execute(sql`
      SELECT pv.product_id, SUM(oi.total_price)::numeric AS revenue, SUM(oi.quantity)::int AS qty
      FROM order_items oi
      JOIN product_variants pv ON pv.id = oi.variant_id
      WHERE oi.order_id = ${orderId}
      GROUP BY pv.product_id
    `);
    return rows as unknown as Array<{ product_id: string; revenue: string; qty: number }>;
  }
}
