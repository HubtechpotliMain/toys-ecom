import { Inject, Injectable, Logger } from '@nestjs/common';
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

function rejectReason(result: PromiseRejectedResult): string {
  const reason = result.reason;
  if (reason instanceof Error) return reason.message;
  return String(reason ?? 'Query failed');
}

@Injectable()
export class AnalyticsService {
  private readonly logger = new Logger(AnalyticsService.name);

  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>, private readonly redis: RedisService) {}
  private get db() { return this.drizzle.db; }

  private async cached<T>(key: string, ttl: number, loader: () => Promise<T>): Promise<T> {
    const hit = await this.redis.getJson<T>(key);
    if (hit) return hit;
    const value = await loader();
    await this.redis.setJson(key, value, ttl);
    return value;
  }

  private queryOrderStats() {
    return this.db.select({
      totalOrders: count(),
      revenue: sql<string>`COALESCE(SUM(${orders.totalAmount}), 0)::text`,
    }).from(orders);
  }

  private queryPendingOrders() {
    return this.db.select({ count: count() }).from(orders).where(eq(orders.status, 'pending'));
  }

  private queryUserStats() {
    return this.db.select({ totalUsers: count() }).from(users).where(isNull(users.deletedAt));
  }

  private queryProductStats() {
    return this.db.select({ totalProducts: count() }).from(products).where(
      and(isNull(products.deletedAt), eq(products.isActive, true)),
    );
  }

  private queryLowStock() {
    return this.db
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
  }

  private queryRecentOrders() {
    return this.db
      .select({
        id: orders.id,
        orderNumber: orders.orderNumber,
        status: orders.status,
        paymentStatus: orders.paymentStatus,
        totalAmount: orders.totalAmount,
        createdAt: orders.createdAt,
        customerName: sql<string>`coalesce(${orders.guestPhone}, 'Customer')`,
        customerEmail: sql<string>`coalesce(${orders.guestPhone}, '')`,
        itemCount: sql<number>`(
          SELECT coalesce(sum(oi.quantity), 0)::int
          FROM order_items oi
          WHERE oi.order_id = ${orders.id}
        )`,
      })
      .from(orders)
      .orderBy(desc(orders.createdAt))
      .limit(10);
  }

  private mapRecentOrders(rows: Awaited<ReturnType<AnalyticsService['queryRecentOrders']>>) {
    return rows.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      customerName: o.customerName,
      customerEmail: o.customerEmail,
      status: o.status,
      paymentStatus: o.paymentStatus,
      totalAmount: String(o.totalAmount ?? '0'),
      itemCount: Number(o.itemCount ?? 1),
      createdAt: o.createdAt.toISOString(),
    }));
  }

  async getDashboardStats() {
    return this.cached('analytics:admin-dashboard-stats', CACHE_TTL.SHORT, async () => {
      const thirtyDaysAgoIso = new Date(Date.now() - 30 * 86400000).toISOString();

      const [
        orderStatsR,
        pendingOrdersR,
        userStatsR,
        productStatsR,
        lowStockR,
        recentOrdersR,
        revenueChartR,
      ] = await Promise.allSettled([
        this.queryOrderStats(),
        this.queryPendingOrders(),
        this.queryUserStats(),
        this.queryProductStats(),
        this.queryLowStock(),
        this.queryRecentOrders(),
        this.db.execute(sql`
          SELECT to_char(date_trunc('day', created_at), 'YYYY-MM-DD') AS date,
                 COALESCE(SUM(total_amount), 0)::text AS revenue
          FROM orders
          WHERE created_at >= ${thirtyDaysAgoIso}::timestamptz
          GROUP BY 1
          ORDER BY 1 ASC
        `),
      ]);

      const errors: Record<string, string> = {};
      if (orderStatsR.status === 'rejected') errors.orderStats = rejectReason(orderStatsR);
      if (pendingOrdersR.status === 'rejected') errors.pendingOrders = rejectReason(pendingOrdersR);
      if (userStatsR.status === 'rejected') errors.userStats = rejectReason(userStatsR);
      if (productStatsR.status === 'rejected') errors.productStats = rejectReason(productStatsR);
      if (lowStockR.status === 'rejected') errors.lowStock = rejectReason(lowStockR);
      if (recentOrdersR.status === 'rejected') errors.recentOrders = rejectReason(recentOrdersR);
      if (revenueChartR.status === 'rejected') errors.revenueChart = rejectReason(revenueChartR);

      if (Object.keys(errors).length) {
        this.logger.warn(`Dashboard partial failure: ${JSON.stringify(errors)}`);
      }

      const orderStats = orderStatsR.status === 'fulfilled' ? orderStatsR.value[0] : undefined;
      const pendingOrders = pendingOrdersR.status === 'fulfilled' ? pendingOrdersR.value[0] : undefined;
      const userStats = userStatsR.status === 'fulfilled' ? userStatsR.value[0] : undefined;
      const productStats = productStatsR.status === 'fulfilled' ? productStatsR.value[0] : undefined;
      const lowStock = lowStockR.status === 'fulfilled' ? lowStockR.value[0] : undefined;
      const recentOrders = recentOrdersR.status === 'fulfilled' ? recentOrdersR.value : [];
      const revenueChartRaw = revenueChartR.status === 'fulfilled' ? revenueChartR.value : [];

      const revenueChart = (Array.isArray(revenueChartRaw) ? revenueChartRaw : []) as Array<{ date: string; revenue: string }>;

      return {
        totalRevenue: orderStats?.revenue ?? '0',
        totalOrders: Number(orderStats?.totalOrders ?? 0),
        totalCustomers: Number(userStats?.totalUsers ?? 0),
        totalProducts: Number(productStats?.totalProducts ?? 0),
        pendingOrders: Number(pendingOrders?.count ?? 0),
        lowStockItems: Number(lowStock?.count ?? 0),
        recentOrders: this.mapRecentOrders(recentOrders),
        revenueChart: revenueChart.map((r) => ({ date: r.date, revenue: r.revenue })),
        _partialErrors: Object.keys(errors).length ? errors : undefined,
      };
    });
  }

  getDashboardWidgetRevenue() {
    return this.cached('analytics:widget:revenue', CACHE_TTL.SHORT, async () => {
      const [rows] = await this.queryOrderStats();
      return { totalRevenue: rows?.revenue ?? '0' };
    });
  }

  getDashboardWidgetOrders() {
    return this.cached('analytics:widget:orders', CACHE_TTL.SHORT, async () => {
      const [rows] = await this.queryOrderStats();
      return { totalOrders: Number(rows?.totalOrders ?? 0) };
    });
  }

  getDashboardWidgetCustomers() {
    return this.cached('analytics:widget:customers', CACHE_TTL.SHORT, async () => {
      const [rows] = await this.queryUserStats();
      return { totalCustomers: Number(rows?.totalUsers ?? 0) };
    });
  }

  getDashboardWidgetProducts() {
    return this.cached('analytics:widget:products', CACHE_TTL.SHORT, async () => {
      const [rows] = await this.queryProductStats();
      return { totalProducts: Number(rows?.totalProducts ?? 0) };
    });
  }

  getDashboardWidgetPendingOrders() {
    return this.cached('analytics:widget:pending-orders', CACHE_TTL.SHORT, async () => {
      const [rows] = await this.queryPendingOrders();
      return { pendingOrders: Number(rows?.count ?? 0) };
    });
  }

  getDashboardWidgetLowStock() {
    return this.cached('analytics:widget:low-stock', CACHE_TTL.SHORT, async () => {
      const [rows] = await this.queryLowStock();
      return { lowStockItems: Number(rows?.count ?? 0) };
    });
  }

  getDashboardWidgetRecentOrders() {
    return this.cached('analytics:widget:recent-orders', CACHE_TTL.SHORT, async () => {
      const rows = await this.queryRecentOrders();
      return { recentOrders: this.mapRecentOrders(rows) };
    });
  }

  async getReportsSummary(range = '30d') {
    const days = rangeToDays(range);
    const fromIso = new Date(Date.now() - days * 86400000).toISOString();

    const [orderStatsR, newCustomersR, topProductsR] = await Promise.allSettled([
      this.db.select({
        orders: count(),
        revenue: sql<string>`COALESCE(SUM(${orders.totalAmount}), 0)::text`,
      }).from(orders).where(sql`${orders.createdAt} >= ${fromIso}::timestamptz`),
      this.db.select({ count: count() }).from(users).where(
        and(isNull(users.deletedAt), sql`${users.createdAt} >= ${fromIso}::timestamptz`),
      ),
      this.db.execute(sql`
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
      `),
    ]);

    const orderStats = orderStatsR.status === 'fulfilled' ? orderStatsR.value[0] : undefined;
    const newCustomers = newCustomersR.status === 'fulfilled' ? newCustomersR.value[0] : undefined;
    const topProductsRaw = topProductsR.status === 'fulfilled' ? topProductsR.value : [];

    const orderCount = Number(orderStats?.orders ?? 0);
    const revenue = orderStats?.revenue ?? '0';
    const aov = orderCount > 0 ? (Number(revenue) / orderCount).toFixed(2) : '0';
    const topProducts = (Array.isArray(topProductsRaw) ? topProductsRaw : []) as Array<{ name: string; revenue: string; units: number }>;

    return {
      revenue,
      orders: orderCount,
      averageOrderValue: aov,
      newCustomers: Number(newCustomers?.count ?? 0),
      topProducts: topProducts.map((p) => ({
        name: p.name ?? 'Unknown',
        revenue: p.revenue ?? '0',
        units: Number(p.units ?? 0),
      })),
    };
  }
}
