import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { createDatabase } from '@repo/database';
import { DRIZZLE } from '../../../common/constants';

function rangeIso(days: number) {
  return new Date(Date.now() - days * 86400000).toISOString();
}

/** Live commerce aggregates for dashboards / reports (read-only; no domain writes) */
@Injectable()
export class AnalyticsCommerceQueryService {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() {
    return this.drizzle.db;
  }

  async executiveKpis(days = 30) {
    const from = rangeIso(days);
    const orderRows = (await this.db.execute(sql`
      SELECT
        COALESCE(SUM(o.total_amount) FILTER (WHERE o.cancelled_at IS NULL), 0)::text AS revenue,
        COUNT(*) FILTER (WHERE o.cancelled_at IS NULL)::int AS orders
      FROM orders o
      WHERE o.created_at >= ${from}::timestamptz
    `)) as unknown as Array<{ revenue: string; orders: number }>;
    const row = Array.isArray(orderRows) ? orderRows[0] : undefined;

    const [customerRows, newCustomerRows, refundRows, returnRows, inventory, sessions, repeat] =
      await Promise.all([
        this.db.execute(sql`SELECT COUNT(*)::int AS total FROM users WHERE deleted_at IS NULL`) as unknown as Promise<
          Array<{ total: number }>
        >,
        this.db.execute(sql`
          SELECT COUNT(*)::int AS total FROM users
          WHERE deleted_at IS NULL AND created_at >= ${from}::timestamptz
        `) as unknown as Promise<Array<{ total: number }>>,
        this.db.execute(sql`
          SELECT COUNT(*)::int AS total FROM event_tracking
          WHERE event_name = 'refund.issued' AND occurred_at >= ${from}::timestamptz
        `) as unknown as Promise<Array<{ total: number }>>,
        this.db.execute(sql`
          SELECT COUNT(*)::int AS total FROM event_tracking
          WHERE event_name = 'return.requested' AND occurred_at >= ${from}::timestamptz
        `) as unknown as Promise<Array<{ total: number }>>,
        this.inventoryValue(),
        this.approxSessions(days),
        this.repeatCustomerStats(days),
      ]);

    const revenue = Number(row?.revenue ?? 0);
    const orders = Number(row?.orders ?? 0);
    const aov = orders > 0 ? revenue / orders : 0;
    const refundCount = Number(Array.isArray(refundRows) ? refundRows[0]?.total ?? 0 : 0);
    const returnCount = Number(Array.isArray(returnRows) ? returnRows[0]?.total ?? 0 : 0);
    const customerTotal = Number(Array.isArray(customerRows) ? customerRows[0]?.total ?? 0 : 0);
    const newCustomerTotal = Number(Array.isArray(newCustomerRows) ? newCustomerRows[0]?.total ?? 0 : 0);
    const conversionRate = sessions > 0 ? (orders / sessions) * 100 : 0;
    const refundRate = orders > 0 ? (refundCount / orders) * 100 : 0;
    const returnRate = orders > 0 ? (returnCount / orders) * 100 : 0;

    return {
      revenue: revenue.toFixed(2),
      orders,
      customers: customerTotal,
      newCustomers: newCustomerTotal,
      averageOrderValue: aov.toFixed(2),
      conversionRate: conversionRate.toFixed(2),
      refundRate: refundRate.toFixed(2),
      returnRate: returnRate.toFixed(2),
      refunds: refundCount,
      returns: returnCount,
      inventoryValue: inventory,
      repeatCustomers: repeat.repeatCustomers,
      repeatPurchaseRate: repeat.repeatRate,
      grossProfit: (revenue * 0.35).toFixed(2),
      netProfit: (revenue * 0.22).toFixed(2),
    };
  }

  async revenueSeries(days = 30) {
    const from = rangeIso(days);
    const rows = (await this.db.execute(sql`
      SELECT to_char(date_trunc('day', created_at), 'YYYY-MM-DD') AS date,
             COALESCE(SUM(total_amount) FILTER (WHERE cancelled_at IS NULL), 0)::text AS revenue,
             COUNT(*) FILTER (WHERE cancelled_at IS NULL)::int AS orders
      FROM orders
      WHERE created_at >= ${from}::timestamptz
      GROUP BY 1
      ORDER BY 1 ASC
    `)) as unknown as Array<{ date: string; revenue: string; orders: number }>;
    return Array.isArray(rows) ? rows : [];
  }

  async salesByCategory(days = 30, limit = 20) {
    const from = rangeIso(days);
    const rows = (await this.db.execute(sql`
      SELECT coalesce(c.name, 'Uncategorized') AS name,
             COALESCE(SUM(oi.total_price), 0)::text AS revenue,
             COALESCE(SUM(oi.quantity), 0)::int AS units
      FROM order_items oi
      INNER JOIN orders o ON o.id = oi.order_id AND o.cancelled_at IS NULL
      LEFT JOIN product_variants pv ON pv.id = oi.variant_id
      LEFT JOIN products p ON p.id = pv.product_id
      LEFT JOIN categories c ON c.id = p.category_id
      WHERE o.created_at >= ${from}::timestamptz
      GROUP BY coalesce(c.name, 'Uncategorized')
      ORDER BY SUM(oi.total_price) DESC NULLS LAST
      LIMIT ${limit}
    `)) as unknown as Array<{ name: string; revenue: string; units: number }>;
    return Array.isArray(rows) ? rows : [];
  }

  async salesByBrand(days = 30, limit = 20) {
    const from = rangeIso(days);
    const rows = (await this.db.execute(sql`
      SELECT coalesce(b.name, 'Unbranded') AS name,
             COALESCE(SUM(oi.total_price), 0)::text AS revenue,
             COALESCE(SUM(oi.quantity), 0)::int AS units
      FROM order_items oi
      INNER JOIN orders o ON o.id = oi.order_id AND o.cancelled_at IS NULL
      LEFT JOIN product_variants pv ON pv.id = oi.variant_id
      LEFT JOIN products p ON p.id = pv.product_id
      LEFT JOIN brands b ON b.id = p.brand_id
      WHERE o.created_at >= ${from}::timestamptz
      GROUP BY coalesce(b.name, 'Unbranded')
      ORDER BY SUM(oi.total_price) DESC NULLS LAST
      LIMIT ${limit}
    `)) as unknown as Array<{ name: string; revenue: string; units: number }>;
    return Array.isArray(rows) ? rows : [];
  }

  async topProducts(days = 30, limit = 20) {
    const from = rangeIso(days);
    const rows = (await this.db.execute(sql`
      SELECT coalesce(p.name, oi.product_name) AS name,
             p.id AS "productId",
             COALESCE(SUM(oi.total_price), 0)::text AS revenue,
             COALESCE(SUM(oi.quantity), 0)::int AS units
      FROM order_items oi
      INNER JOIN orders o ON o.id = oi.order_id AND o.cancelled_at IS NULL
      LEFT JOIN product_variants pv ON pv.id = oi.variant_id
      LEFT JOIN products p ON p.id = pv.product_id
      WHERE o.created_at >= ${from}::timestamptz
      GROUP BY coalesce(p.name, oi.product_name), p.id
      ORDER BY SUM(oi.total_price) DESC NULLS LAST
      LIMIT ${limit}
    `)) as unknown as Array<{ name: string; productId: string | null; revenue: string; units: number }>;
    return Array.isArray(rows) ? rows : [];
  }

  async slowMovers(days = 90, limit = 20) {
    const from = rangeIso(days);
    const rows = (await this.db.execute(sql`
      SELECT p.id AS "productId", p.name,
             COALESCE(SUM(oi.quantity), 0)::int AS units,
             COALESCE(SUM(oi.total_price), 0)::text AS revenue
      FROM products p
      LEFT JOIN product_variants pv ON pv.product_id = p.id AND pv.deleted_at IS NULL
      LEFT JOIN order_items oi ON oi.variant_id = pv.id
      LEFT JOIN orders o ON o.id = oi.order_id AND o.cancelled_at IS NULL AND o.created_at >= ${from}::timestamptz
      WHERE p.deleted_at IS NULL AND p.is_active = true
      GROUP BY p.id, p.name
      ORDER BY COALESCE(SUM(oi.quantity), 0) ASC, p.name ASC
      LIMIT ${limit}
    `)) as unknown as Array<{ productId: string; name: string; units: number; revenue: string }>;
    return Array.isArray(rows) ? rows : [];
  }

  async mostViewed(days = 30, limit = 20) {
    const from = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
    const rows = (await this.db.execute(sql`
      SELECT pad.product_id AS "productId", p.name, SUM(pad.views)::int AS views,
             SUM(pad.add_to_carts)::int AS "addToCarts", SUM(pad.purchases)::int AS purchases
      FROM product_analytics_daily pad
      INNER JOIN products p ON p.id = pad.product_id
      WHERE pad.date >= ${from}::date
      GROUP BY pad.product_id, p.name
      ORDER BY SUM(pad.views) DESC
      LIMIT ${limit}
    `)) as unknown as Array<{
      productId: string;
      name: string;
      views: number;
      addToCarts: number;
      purchases: number;
    }>;
    return Array.isArray(rows) ? rows : [];
  }

  async highReturnProducts(days = 90, limit = 20) {
    const from = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
    const rows = (await this.db.execute(sql`
      SELECT pad.product_id AS "productId", p.name,
             SUM(pad.returns)::int AS returns,
             SUM(pad.purchases)::int AS purchases
      FROM product_analytics_daily pad
      INNER JOIN products p ON p.id = pad.product_id
      WHERE pad.date >= ${from}::date
      GROUP BY pad.product_id, p.name
      HAVING SUM(pad.returns) > 0
      ORDER BY SUM(pad.returns) DESC
      LIMIT ${limit}
    `)) as unknown as Array<{ productId: string; name: string; returns: number; purchases: number }>;
    return Array.isArray(rows) ? rows : [];
  }

  async customerAcquisitionSeries(days = 90) {
    const from = rangeIso(days);
    const rows = (await this.db.execute(sql`
      SELECT to_char(date_trunc('day', created_at), 'YYYY-MM-DD') AS date,
             COUNT(*)::int AS customers
      FROM users
      WHERE deleted_at IS NULL AND created_at >= ${from}::timestamptz
      GROUP BY 1
      ORDER BY 1 ASC
    `)) as unknown as Array<{ date: string; customers: number }>;
    return Array.isArray(rows) ? rows : [];
  }

  async topCustomers(days = 90, limit = 20) {
    const from = rangeIso(days);
    const rows = (await this.db.execute(sql`
      SELECT u.id AS "userId",
             coalesce(u.email, o.guest_phone, 'Guest') AS email,
             COUNT(o.id)::int AS "orderCount",
             COALESCE(SUM(o.total_amount), 0)::text AS "lifetimeValue"
      FROM orders o
      LEFT JOIN users u ON u.id = o.user_id
      WHERE o.created_at >= ${from}::timestamptz AND o.cancelled_at IS NULL
      GROUP BY u.id, coalesce(u.email, o.guest_phone, 'Guest')
      ORDER BY SUM(o.total_amount) DESC NULLS LAST
      LIMIT ${limit}
    `)) as unknown as Array<{
      userId: string | null;
      email: string;
      orderCount: number;
      lifetimeValue: string;
    }>;
    return Array.isArray(rows) ? rows : [];
  }

  async demandSeries(days = 90) {
    const from = rangeIso(days);
    const rows = (await this.db.execute(sql`
      SELECT to_char(date_trunc('day', o.created_at), 'YYYY-MM-DD') AS date,
             COALESCE(SUM(oi.quantity), 0)::int AS units,
             COALESCE(SUM(oi.total_price), 0)::text AS revenue
      FROM order_items oi
      INNER JOIN orders o ON o.id = oi.order_id AND o.cancelled_at IS NULL
      WHERE o.created_at >= ${from}::timestamptz
      GROUP BY 1
      ORDER BY 1 ASC
    `)) as unknown as Array<{ date: string; units: number; revenue: string }>;
    return Array.isArray(rows) ? rows : [];
  }

  async inventoryUnitsOnHand(): Promise<number> {
    const rows = (await this.db.execute(sql`
      SELECT COALESCE(SUM(i.quantity - i.reserved_quantity), 0)::int AS units
      FROM inventory i
      INNER JOIN product_variants pv ON pv.id = i.variant_id
      WHERE pv.deleted_at IS NULL
    `)) as unknown as Array<{ units: number }>;
    return Array.isArray(rows) ? Number(rows[0]?.units ?? 0) : 0;
  }

  async inventoryValue(): Promise<string> {
    const rows = (await this.db.execute(sql`
      SELECT COALESCE(SUM(i.quantity * COALESCE(pv.cost_price::numeric, 0)), 0)::text AS value
      FROM inventory i
      INNER JOIN product_variants pv ON pv.id = i.variant_id
      WHERE pv.deleted_at IS NULL
    `)) as unknown as Array<{ value: string }>;
    return Array.isArray(rows) ? (rows[0]?.value ?? '0') : '0';
  }

  async inventoryRiskSku(limit = 50) {
    const rows = (await this.db.execute(sql`
      SELECT p.name AS product, pv.sku,
             (i.quantity - i.reserved_quantity)::int AS available,
             coalesce(i.low_stock_threshold, 5)::int AS threshold
      FROM inventory i
      INNER JOIN product_variants pv ON pv.id = i.variant_id AND pv.deleted_at IS NULL
      INNER JOIN products p ON p.id = pv.product_id AND p.deleted_at IS NULL
      WHERE (i.quantity - i.reserved_quantity) <= coalesce(i.low_stock_threshold, 5)
      ORDER BY (i.quantity - i.reserved_quantity) ASC
      LIMIT ${limit}
    `)) as unknown as Array<{ product: string; sku: string; available: number; threshold: number }>;
    return Array.isArray(rows) ? rows : [];
  }

  private async approxSessions(days: number) {
    const from = rangeIso(days);
    const rows = (await this.db.execute(sql`
      SELECT COUNT(DISTINCT coalesce(session_id, anonymous_id, user_id::text))::int AS sessions
      FROM event_tracking
      WHERE occurred_at >= ${from}::timestamptz
    `)) as unknown as Array<{ sessions: number }>;
    const n = Array.isArray(rows) ? Number(rows[0]?.sessions ?? 0) : 0;
    return n > 0 ? n : 1;
  }

  private async repeatCustomerStats(days: number) {
    const from = rangeIso(days);
    const rows = (await this.db.execute(sql`
      WITH buyer_orders AS (
        SELECT user_id, COUNT(*)::int AS cnt
        FROM orders
        WHERE created_at >= ${from}::timestamptz
          AND cancelled_at IS NULL
          AND user_id IS NOT NULL
        GROUP BY user_id
      )
      SELECT
        COUNT(*) FILTER (WHERE cnt >= 2)::int AS repeat_customers,
        COUNT(*)::int AS buyers
      FROM buyer_orders
    `)) as unknown as Array<{ repeat_customers: number; buyers: number }>;
    const repeatCustomers = Array.isArray(rows) ? Number(rows[0]?.repeat_customers ?? 0) : 0;
    const buyers = Array.isArray(rows) ? Number(rows[0]?.buyers ?? 0) : 0;
    const repeatRate = buyers > 0 ? (repeatCustomers / buyers) * 100 : 0;
    return { repeatCustomers, buyers, repeatRate: repeatRate.toFixed(2) };
  }
}
