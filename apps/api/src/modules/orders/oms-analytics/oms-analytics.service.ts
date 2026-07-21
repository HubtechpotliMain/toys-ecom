import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gte, inArray, sql } from 'drizzle-orm';
import {
  createDatabase,
  orders,
  packingJobs,
  returns,
  warehouses,
} from '@repo/database';
import { DRIZZLE } from '../../../common/constants';
import {
  SLA_OPEN_STATUSES,
  SLA_THRESHOLDS_HOURS,
  agingBucket,
  hoursBetween,
  isSlaBreach,
  parseAnalyticsRange,
  stageForStatus,
} from './oms-sla.utils';

@Injectable()
export class OmsAnalyticsService {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() {
    return this.drizzle.db;
  }

  async getKpis(range = '30d') {
    const { from, days } = parseAnalyticsRange(range);
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const [row] = await this.db
      .select({
        totalOrders: sql<number>`count(*) filter (where ${orders.createdAt} >= ${from})::int`,
        revenue: sql<string>`coalesce(sum(${orders.totalAmount}) filter (where ${orders.createdAt} >= ${from} and ${orders.status} not in ('cancelled', 'failed') and ${orders.paymentStatus} in ('captured', 'pending')), 0)`,
        aov: sql<string>`coalesce(avg(${orders.totalAmount}) filter (where ${orders.createdAt} >= ${from} and ${orders.status} not in ('cancelled', 'failed')), 0)`,
        todayOrders: sql<number>`count(*) filter (where ${orders.createdAt} >= ${todayStart})::int`,
        todayRevenue: sql<string>`coalesce(sum(${orders.totalAmount}) filter (where ${orders.createdAt} >= ${todayStart} and ${orders.status} not in ('cancelled', 'failed') and ${orders.paymentStatus} in ('captured', 'pending')), 0)`,
        pendingOrders: sql<number>`count(*) filter (where ${orders.status} = 'pending')::int`,
        confirmedOrders: sql<number>`count(*) filter (where ${orders.status} = 'confirmed')::int`,
        processingOrders: sql<number>`count(*) filter (where ${orders.status} in ('processing', 'packed', 'ready_to_ship'))::int`,
        shippedOrders: sql<number>`count(*) filter (where ${orders.status} in ('shipped', 'out_for_delivery'))::int`,
        deliveredOrders: sql<number>`count(*) filter (where ${orders.status} in ('delivered', 'completed') and ${orders.createdAt} >= ${from})::int`,
        cancelledOrders: sql<number>`count(*) filter (where ${orders.status} = 'cancelled' and ${orders.createdAt} >= ${from})::int`,
        refundedOrders: sql<number>`count(*) filter (where ${orders.status} in ('refunded', 'partially_refunded') and ${orders.createdAt} >= ${from})::int`,
        failedPayments: sql<number>`count(*) filter (where ${orders.paymentStatus} = 'failed')::int`,
        codOrders: sql<number>`count(*) filter (where ${orders.paymentMethod} = 'cod' and ${orders.createdAt} >= ${from})::int`,
        deliveredForReturnRate: sql<number>`count(*) filter (where ${orders.createdAt} >= ${from} and ${orders.status} in ('delivered', 'completed'))::int`,
      })
      .from(orders);

    const [returnCount] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(returns)
      .where(gte(returns.createdAt, from));

    const delivered = row?.deliveredForReturnRate ?? 0;
    const returnRate =
      delivered > 0 ? (((returnCount?.count ?? 0) / delivered) * 100).toFixed(1) : '0.0';

    return {
      range,
      days,
      totalOrders: row?.totalOrders ?? 0,
      revenue: String(row?.revenue ?? '0'),
      aov: Number(row?.aov ?? 0).toFixed(2),
      todayOrders: row?.todayOrders ?? 0,
      todayRevenue: String(row?.todayRevenue ?? '0'),
      pendingOrders: row?.pendingOrders ?? 0,
      confirmedOrders: row?.confirmedOrders ?? 0,
      processingOrders: row?.processingOrders ?? 0,
      shippedOrders: row?.shippedOrders ?? 0,
      deliveredOrders: row?.deliveredOrders ?? 0,
      cancelledOrders: row?.cancelledOrders ?? 0,
      refundedOrders: row?.refundedOrders ?? 0,
      failedPayments: row?.failedPayments ?? 0,
      codOrders: row?.codOrders ?? 0,
      returnRate,
    };
  }

  async getSlaDashboard() {
    const now = new Date();
    const openRows = await this.db
      .select({
        id: orders.id,
        orderNumber: orders.orderNumber,
        status: orders.status,
        warehouseId: orders.warehouseId,
        updatedAt: orders.updatedAt,
        createdAt: orders.createdAt,
      })
      .from(orders)
      .where(inArray(orders.status, [...SLA_OPEN_STATUSES]))
      .orderBy(orders.updatedAt)
      .limit(500);

    const aging = {
      under_4h: 0,
      under_24h: 0,
      under_48h: 0,
      over_48h: 0,
    };
    const byStatus: Record<string, { total: number; breaches: number }> = {};
    const breaches: Array<{
      id: string;
      orderNumber: string;
      status: string;
      ageHours: number;
      stage: string;
      thresholdHours: number;
    }> = [];

    for (const row of openRows) {
      const ageHours = hoursBetween(row.updatedAt, now);
      aging[agingBucket(ageHours)] += 1;
      const bucket = byStatus[row.status] ?? { total: 0, breaches: 0 };
      bucket.total += 1;
      const stage = stageForStatus(row.status);
      if (stage && isSlaBreach(stage, ageHours)) {
        bucket.breaches += 1;
        if (breaches.length < 50) {
          breaches.push({
            id: row.id,
            orderNumber: row.orderNumber,
            status: row.status,
            ageHours: Math.round(ageHours * 10) / 10,
            stage,
            thresholdHours: SLA_THRESHOLDS_HOURS[stage],
          });
        }
      }
      byStatus[row.status] = bucket;
    }

    const [packTat] = await this.db
      .select({
        avgMinutes: sql<string>`coalesce(avg(extract(epoch from (${packingJobs.completedAt} - ${packingJobs.startedAt})) / 60), 0)`,
        completed: sql<number>`count(*)::int`,
      })
      .from(packingJobs)
      .where(and(sql`${packingJobs.completedAt} is not null`, sql`${packingJobs.startedAt} is not null`));

    const [returnTat] = await this.db
      .select({
        avgHours: sql<string>`coalesce(avg(extract(epoch from (${returns.qcCompletedAt} - ${returns.receivedAt})) / 3600), 0)`,
        completed: sql<number>`count(*)::int`,
      })
      .from(returns)
      .where(and(sql`${returns.qcCompletedAt} is not null`, sql`${returns.receivedAt} is not null`));

    const stageResult = await this.db.execute(sql`
      with ordered as (
        select
          order_id,
          to_status,
          created_at,
          lag(created_at) over (partition by order_id order by created_at) as prev_at
        from order_status_history
        where created_at >= now() - interval '30 days'
      )
      select
        to_status as status,
        round(avg(extract(epoch from (created_at - prev_at)) / 3600)::numeric, 2) as avg_hours,
        count(*)::int as samples
      from ordered
      where prev_at is not null
        and to_status in ('confirmed', 'processing', 'packed', 'ready_to_ship', 'shipped', 'delivered')
      group by to_status
      order by avg_hours desc
    `);
    const stageRows = Array.isArray(stageResult)
      ? stageResult
      : ((stageResult as { rows?: unknown[] }).rows ?? []);

    return {
      thresholds: SLA_THRESHOLDS_HOURS,
      openOrders: openRows.length,
      aging,
      byStatus,
      breaches: breaches.sort((a, b) => b.ageHours - a.ageHours),
      packing: {
        avgMinutes: Number(packTat?.avgMinutes ?? 0).toFixed(1),
        completed: packTat?.completed ?? 0,
      },
      returns: {
        avgQcHours: Number(returnTat?.avgHours ?? 0).toFixed(1),
        completed: returnTat?.completed ?? 0,
        qcThresholdHours: SLA_THRESHOLDS_HOURS.returnQc,
      },
      stageDurations: stageRows as Array<{
        status: string;
        avg_hours: string;
        samples: number;
      }>,
    };
  }

  async getReports(range = '30d') {
    const { from, days } = parseAnalyticsRange(range);

    const byStatus = await this.db
      .select({
        status: orders.status,
        count: sql<number>`count(*)::int`,
        revenue: sql<string>`coalesce(sum(${orders.totalAmount}), 0)`,
      })
      .from(orders)
      .where(gte(orders.createdAt, from))
      .groupBy(orders.status)
      .orderBy(sql`count(*) desc`);

    const byChannel = await this.db
      .select({
        channel: orders.channel,
        count: sql<number>`count(*)::int`,
        revenue: sql<string>`coalesce(sum(${orders.totalAmount}), 0)`,
      })
      .from(orders)
      .where(gte(orders.createdAt, from))
      .groupBy(orders.channel)
      .orderBy(sql`count(*) desc`);

    const byPayment = await this.db
      .select({
        paymentMethod: orders.paymentMethod,
        count: sql<number>`count(*)::int`,
        revenue: sql<string>`coalesce(sum(${orders.totalAmount}), 0)`,
      })
      .from(orders)
      .where(gte(orders.createdAt, from))
      .groupBy(orders.paymentMethod)
      .orderBy(sql`count(*) desc`);

    const byWarehouse = await this.db
      .select({
        warehouseId: orders.warehouseId,
        warehouseName: warehouses.name,
        count: sql<number>`count(*)::int`,
        revenue: sql<string>`coalesce(sum(${orders.totalAmount}), 0)`,
      })
      .from(orders)
      .leftJoin(warehouses, eq(orders.warehouseId, warehouses.id))
      .where(gte(orders.createdAt, from))
      .groupBy(orders.warehouseId, warehouses.name)
      .orderBy(sql`count(*) desc`);

    const daily = await this.db
      .select({
        date: sql<string>`to_char(${orders.createdAt}::date, 'YYYY-MM-DD')`,
        orders: sql<number>`count(*)::int`,
        revenue: sql<string>`coalesce(sum(${orders.totalAmount}) filter (where ${orders.status} not in ('cancelled', 'failed')), 0)`,
      })
      .from(orders)
      .where(gte(orders.createdAt, from))
      .groupBy(sql`${orders.createdAt}::date`)
      .orderBy(sql`${orders.createdAt}::date`);

    const [returnStats] = await this.db
      .select({
        requested: sql<number>`count(*)::int`,
        refunded: sql<number>`count(*) filter (where ${returns.status} = 'refunded')::int`,
        rejected: sql<number>`count(*) filter (where ${returns.status} = 'rejected')::int`,
      })
      .from(returns)
      .where(gte(returns.createdAt, from));

    return {
      range,
      days,
      byStatus,
      byChannel,
      byPayment,
      byWarehouse: byWarehouse.map((w) => ({
        warehouseId: w.warehouseId,
        warehouseName: w.warehouseName ?? 'Unassigned',
        count: w.count,
        revenue: w.revenue,
      })),
      daily,
      returns: returnStats ?? { requested: 0, refunded: 0, rejected: 0 },
    };
  }
}
