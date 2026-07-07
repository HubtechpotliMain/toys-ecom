import { count, eq, gte, sql } from 'drizzle-orm';
import type { Database } from '../index';
import { orders, products, users } from '../schema';

export async function getDashboardStats(db: Database) {
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const [[userStats], [productStats], [orderStats], [revenueStats]] = await Promise.all([
    db.select({ total: count() }).from(users),
    db.select({ total: count() }).from(products).where(eq(products.isActive, true)),
    db
      .select({ total: count() })
      .from(orders)
      .where(gte(orders.createdAt, thirtyDaysAgo)),
    db
      .select({
        revenue: sql<string>`COALESCE(SUM(${orders.totalAmount}), 0)`,
      })
      .from(orders)
      .where(gte(orders.createdAt, thirtyDaysAgo)),
  ]);

  return {
    totalUsers: userStats?.total ?? 0,
    activeProducts: productStats?.total ?? 0,
    ordersLast30Days: orderStats?.total ?? 0,
    revenueLast30Days: revenueStats?.revenue ?? '0',
  };
}
