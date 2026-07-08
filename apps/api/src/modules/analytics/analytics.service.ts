import { Inject, Injectable } from '@nestjs/common';
import { and, count, desc, eq, isNull, sql } from 'drizzle-orm';
import { createDatabase, inventory, orders, productVariants, products, users } from '@repo/database';
import { DRIZZLE } from '../../common/constants';
import { RedisService } from '../../redis/redis.module';
import { CACHE_TTL } from '../../common/constants';

function rangeToDays(range?: string): number {
  switch (range) {
    case '7d': return 7;
    case '90d': return 90;
    case '1y': return 365;
    case '30d':
    default: return 30;
  }
}

@Injectable()
export class AnalyticsService {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>, private readonly redis: RedisService) {}
  private get db() { return this.drizzle.db; }

  async getDashboardStats() {
    const cacheKey = 'analytics:admin-dashboard-stats';
    const cached = await this.redis.getJson(cacheKey);
    if (cached) return cached;

    const thirtyDaysAgoIso = new Date(Date.now() - 30 * 86400000).toISOString();
    const [orderStats] = await this.db.select({
      totalOrders: count(),
      revenue: sql<string>`COALESCE(SUM(${orders.totalAmount}), 0)::text`,
    }).from(orders);

    const [pendingOrders] = await this.db.select({ count: count() }).from(orders).where(
      eq(orders.status, 'pending'),
    );

    const [userStats] = await this.db.select({ totalUsers: count() }).from(users).where(isNull(users.deletedAt));
    const [productStats] = await this.db.select({ totalProducts: count() }).from(products).where(
      and(isNull(products.deletedAt), eq(products.isActive, true)),
    );

    const [lowStock] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(inventory)
      .innerJoin(productVariants, eq(inventory.variantId, productVariants.id))
      .where(
        and(
          isNull(productVariants.deletedAt),
          sql`${inventory.quantity} - ${inventory.reservedQuantity} > 0`,
          sql`${inventory.quantity} - ${inventory.reservedQuantity} <= coalesce(${inventory.lowStockThreshold}, 5)`,
        ),
      );

    const recentOrders = await this.db
      .select({
        id: orders.id,
        orderNumber: orders.orderNumber,
        status: orders.status,
        paymentStatus: orders.paymentStatus,
        totalAmount: orders.totalAmount,
        createdAt: orders.createdAt,
        customerName: sql<string>`coalesce(${orders.guestEmail}, 'Customer')`,
        customerEmail: sql<string>`coalesce(${orders.guestEmail}, '')`,
        itemCount: sql<number>`(
          SELECT coalesce(sum(oi.quantity), 0)::int
          FROM order_items oi
          WHERE oi.order_id = ${orders.id}
        )`,
      })
      .from(orders)
      .orderBy(desc(orders.createdAt))
      .limit(10);

    const revenueChart = await this.db.execute(sql`
      SELECT to_char(date_trunc('day', created_at), 'YYYY-MM-DD') AS date,
             COALESCE(SUM(total_amount), 0)::text AS revenue
      FROM orders
      WHERE created_at >= ${thirtyDaysAgoIso}::timestamptz
      GROUP BY 1
      ORDER BY 1 ASC
    `) as unknown as Array<{ date: string; revenue: string }>;

    const stats = {
      totalRevenue: orderStats?.revenue ?? '0',
      totalOrders: Number(orderStats?.totalOrders ?? 0),
      totalCustomers: Number(userStats?.totalUsers ?? 0),
      totalProducts: Number(productStats?.totalProducts ?? 0),
      pendingOrders: Number(pendingOrders?.count ?? 0),
      lowStockItems: Number(lowStock?.count ?? 0),
      recentOrders: recentOrders.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        customerName: o.customerName,
        customerEmail: o.customerEmail,
        status: o.status,
        paymentStatus: o.paymentStatus,
        totalAmount: String(o.totalAmount ?? '0'),
        itemCount: Number(o.itemCount ?? 1),
        createdAt: o.createdAt.toISOString(),
      })),
      revenueChart: (Array.isArray(revenueChart) ? revenueChart : []).map((r) => ({
        date: r.date,
        revenue: r.revenue,
      })),
    };
    await this.redis.setJson(cacheKey, stats, CACHE_TTL.SHORT);
    return stats;
  }

  async getReportsSummary(range = '30d') {
    const days = rangeToDays(range);
    const fromIso = new Date(Date.now() - days * 86400000).toISOString();

    const [orderStats] = await this.db.select({
      orders: count(),
      revenue: sql<string>`COALESCE(SUM(${orders.totalAmount}), 0)::text`,
    }).from(orders).where(sql`${orders.createdAt} >= ${fromIso}::timestamptz`);

    const orderCount = Number(orderStats?.orders ?? 0);
    const revenue = orderStats?.revenue ?? '0';
    const aov = orderCount > 0
      ? (Number(revenue) / orderCount).toFixed(2)
      : '0';

    const [newCustomers] = await this.db.select({ count: count() }).from(users).where(
      and(isNull(users.deletedAt), sql`${users.createdAt} >= ${fromIso}::timestamptz`),
    );

    const topProducts = await this.db.execute(sql`
      SELECT coalesce(p.name, oi.product_name) AS name,
             COALESCE(SUM(oi.total_price), 0)::text AS revenue,
             COALESCE(SUM(oi.quantity), 0)::int AS units
      FROM order_items oi
      INNER JOIN orders o ON o.id = oi.order_id
      LEFT JOIN product_variants pv ON pv.id = oi.variant_id
      LEFT JOIN products p ON p.id = pv.product_id
      WHERE o.created_at >= ${fromIso}::timestamptz
      GROUP BY coalesce(p.name, oi.product_name)
      ORDER BY SUM(oi.total_price) DESC NULLS LAST
      LIMIT 10
    `) as unknown as Array<{ name: string; revenue: string; units: number }>;

    return {
      revenue,
      orders: orderCount,
      averageOrderValue: aov,
      newCustomers: Number(newCustomers?.count ?? 0),
      topProducts: (Array.isArray(topProducts) ? topProducts : []).map((p) => ({
        name: p.name ?? 'Unknown',
        revenue: p.revenue ?? '0',
        units: Number(p.units ?? 0),
      })),
    };
  }
}
