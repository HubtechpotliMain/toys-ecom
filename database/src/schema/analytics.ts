import {
  pgTable,
  varchar,
  text,
  integer,
  numeric,
  uuid,
  date,
  timestamp,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { id, timestamps, metadataColumn } from './_shared';
import { users } from './auth';
import { products } from './catalog';

export const eventTracking = pgTable(
  'event_tracking',
  {
    id: id(),
    eventName: varchar('event_name', { length: 100 }).notNull(),
    userId: uuid('user_id').references(() => users.id),
    sessionId: varchar('session_id', { length: 100 }),
    ...metadataColumn,
    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_event_tracking_name_time').on(table.eventName, table.occurredAt),
    index('idx_event_tracking_user').on(table.userId),
    index('idx_event_tracking_session').on(table.sessionId),
  ],
);

export const productAnalyticsDaily = pgTable(
  'product_analytics_daily',
  {
    id: id(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    date: date('date').notNull(),
    views: integer('views').notNull().default(0),
    addToCarts: integer('add_to_carts').notNull().default(0),
    purchases: integer('purchases').notNull().default(0),
    revenue: numeric('revenue', { precision: 12, scale: 2 }).notNull().default('0'),
    uniqueVisitors: integer('unique_visitors').notNull().default(0),
    wishlistAdds: integer('wishlist_adds').notNull().default(0),
    clicks: integer('clicks').notNull().default(0),
    returns: integer('returns').notNull().default(0),
    refunds: integer('refunds').notNull().default(0),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_product_analytics_daily').on(table.productId, table.date),
    index('idx_product_analytics_date').on(table.date),
  ],
);

export const searchAnalyticsDaily = pgTable(
  'search_analytics_daily',
  {
    id: id(),
    date: date('date').notNull(),
    query: varchar('query', { length: 255 }).notNull(),
    searchCount: integer('search_count').notNull().default(0),
    clickCount: integer('click_count').notNull().default(0),
    zeroResultCount: integer('zero_result_count').notNull().default(0),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_search_analytics_daily').on(table.date, table.query),
    index('idx_search_analytics_date').on(table.date),
  ],
);

export const customerAnalytics = pgTable(
  'customer_analytics',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: 'cascade' }),
    lifetimeValue: numeric('lifetime_value', { precision: 12, scale: 2 }).notNull().default('0'),
    orderCount: integer('order_count').notNull().default(0),
    lastOrderAt: timestamp('last_order_at', { withTimezone: true }),
    averageOrderValue: numeric('average_order_value', { precision: 12, scale: 2 }),
    ...timestamps,
  },
  (table) => [index('idx_customer_analytics_user').on(table.userId)],
);

export const orderAnalytics = pgTable(
  'order_analytics',
  {
    id: id(),
    orderId: uuid('order_id').notNull().unique(),
    channel: varchar('channel', { length: 50 }),
    utmSource: varchar('utm_source', { length: 100 }),
    utmMedium: varchar('utm_medium', { length: 100 }),
    utmCampaign: varchar('utm_campaign', { length: 100 }),
    conversionPath: metadataColumn.metadata,
    ...timestamps,
  },
  (table) => [index('idx_order_analytics_channel').on(table.channel)],
);

export const conversionFunnels = pgTable(
  'conversion_funnels',
  {
    id: id(),
    date: date('date').notNull(),
    funnelName: varchar('funnel_name', { length: 100 }).notNull(),
    stepName: varchar('step_name', { length: 100 }).notNull(),
    count: integer('count').notNull().default(0),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_conversion_funnel').on(table.date, table.funnelName, table.stepName),
    index('idx_conversion_funnels_date').on(table.date),
  ],
);

export const revenueReports = pgTable(
  'revenue_reports',
  {
    id: id(),
    date: date('date').notNull().unique(),
    grossRevenue: numeric('gross_revenue', { precision: 14, scale: 2 }).notNull().default('0'),
    netRevenue: numeric('net_revenue', { precision: 14, scale: 2 }).notNull().default('0'),
    orderCount: integer('order_count').notNull().default(0),
    refundAmount: numeric('refund_amount', { precision: 14, scale: 2 }).notNull().default('0'),
    ...timestamps,
  },
  (table) => [index('idx_revenue_reports_date').on(table.date)],
);

export const dashboardSnapshots = pgTable(
  'dashboard_snapshots',
  {
    id: id(),
    snapshotDate: date('snapshot_date').notNull(),
    metricKey: varchar('metric_key', { length: 100 }).notNull(),
    metricValue: numeric('metric_value', { precision: 18, scale: 4 }).notNull(),
    ...metadataColumn,
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_dashboard_snapshot').on(table.snapshotDate, table.metricKey),
    index('idx_dashboard_snapshots_date').on(table.snapshotDate),
  ],
);
