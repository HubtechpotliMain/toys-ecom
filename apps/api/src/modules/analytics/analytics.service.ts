import { Inject, Injectable } from '@nestjs/common';
import { count, eq, gte, sql } from 'drizzle-orm';
import { createDatabase, orders, products, users } from '@repo/database';
import { DRIZZLE } from '../../common/constants';
import { RedisService } from '../../redis/redis.module';
import { CACHE_TTL } from '../../common/constants';

@Injectable()
export class AnalyticsService {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>, private readonly redis: RedisService) {}
  private get db() { return this.drizzle.db; }

  async getDashboardStats() {
    const cached = await this.redis.getJson('analytics:dashboard');
    if (cached) return cached;

    const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000);
    const [orderStats] = await this.db.select({
      totalOrders: count(),
      revenue: sql<string>`COALESCE(SUM(${orders.totalAmount}), 0)`,
    }).from(orders).where(gte(orders.createdAt, thirtyDaysAgo));

    const [userStats] = await this.db.select({ totalUsers: count() }).from(users);
    const [productStats] = await this.db.select({ totalProducts: count() }).from(products).where(eq(products.isActive, true));

    const stats = {
      period: '30d',
      orders: Number(orderStats?.totalOrders ?? 0),
      revenue: orderStats?.revenue ?? '0',
      users: Number(userStats?.totalUsers ?? 0),
      activeProducts: Number(productStats?.totalProducts ?? 0),
    };
    await this.redis.setJson('analytics:dashboard', stats, CACHE_TTL.SHORT);
    return stats;
  }
}
