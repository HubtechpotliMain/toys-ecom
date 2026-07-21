import {
  pgTable,
  varchar,
  text,
  integer,
  numeric,
  uuid,
  date,
  timestamp,
  boolean,
  index,
  uniqueIndex,
  primaryKey,
} from 'drizzle-orm/pg-core';
import { id, timestamps, metadataColumn } from './_shared';
import { users } from './auth';
import { products } from './catalog';

/**
 * Immutable business event log — Document 015
 * Partitioned by RANGE(occurred_at) in migration 0041 for enterprise scale.
 */
export const eventTracking = pgTable(
  'event_tracking',
  {
    id: uuid('id').notNull().defaultRandom(),
    eventName: varchar('event_name', { length: 100 }).notNull(),
    userId: uuid('user_id').references(() => users.id),
    sessionId: varchar('session_id', { length: 100 }),
    anonymousId: varchar('anonymous_id', { length: 100 }),
    brandId: uuid('brand_id'),
    sourceModule: varchar('source_module', { length: 50 }).notNull().default('api'),
    idempotencyKey: varchar('idempotency_key', { length: 191 }),
    eventVersion: integer('event_version').notNull().default(1),
    processedAt: timestamp('processed_at', { withTimezone: true }),
    ...metadataColumn,
    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.id, table.occurredAt], name: 'event_tracking_pkey' }),
    index('idx_event_tracking_name_time').on(table.eventName, table.occurredAt),
    index('idx_event_tracking_user').on(table.userId),
    index('idx_event_tracking_session').on(table.sessionId),
    index('idx_event_tracking_source').on(table.sourceModule, table.occurredAt),
    index('idx_event_tracking_brand').on(table.brandId, table.occurredAt),
    index('idx_event_tracking_unprocessed').on(table.processedAt),
  ],
);

/** Cross-partition idempotency (migration 0041) */
export const analyticsEventIdempotency = pgTable('analytics_event_idempotency', {
  idempotencyKey: varchar('idempotency_key', { length: 191 }).primaryKey(),
  eventId: uuid('event_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Alert notification channels (email / whatsapp targets) */
export const analyticsAlertChannels = pgTable(
  'analytics_alert_channels',
  {
    id: id(),
    channel: varchar('channel', { length: 30 }).notNull(),
    target: varchar('target', { length: 255 }).notNull(),
    minSeverity: varchar('min_severity', { length: 20 }).notNull().default('warning'),
    isActive: boolean('is_active').notNull().default(true),
    ...metadataColumn,
    ...timestamps,
  },
  (table) => [index('idx_analytics_alert_channels_active').on(table.isActive, table.channel)],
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

/** Config-driven metric definitions — never hardcode reports */
export const analyticsMetricDefinitions = pgTable(
  'analytics_metric_definitions',
  {
    id: id(),
    key: varchar('key', { length: 100 }).notNull().unique(),
    name: varchar('name', { length: 255 }).notNull(),
    description: text('description'),
    category: varchar('category', { length: 50 }).notNull(),
    aggregation: varchar('aggregation', { length: 30 }).notNull().default('sum'),
    unit: varchar('unit', { length: 30 }).notNull().default('count'),
    sourceEvent: varchar('source_event', { length: 100 }),
    formula: text('formula'),
    isActive: boolean('is_active').notNull().default(true),
    ...metadataColumn,
    ...timestamps,
  },
  (table) => [
    index('idx_analytics_metric_category').on(table.category),
    index('idx_analytics_metric_active').on(table.isActive),
  ],
);

/** Config-driven dashboard layouts */
export const analyticsDashboardDefinitions = pgTable(
  'analytics_dashboard_definitions',
  {
    id: id(),
    slug: varchar('slug', { length: 100 }).notNull().unique(),
    name: varchar('name', { length: 255 }).notNull(),
    description: text('description'),
    dashboardType: varchar('dashboard_type', { length: 50 }).notNull().default('executive'),
    layout: metadataColumn.metadata,
    isActive: boolean('is_active').notNull().default(true),
    ...metadataColumn,
    ...timestamps,
  },
  (table) => [
    index('idx_analytics_dashboard_type').on(table.dashboardType),
    index('idx_analytics_dashboard_active').on(table.isActive),
  ],
);

/** Generic daily KPI materialization (multi-brand ready) */
export const analyticsKpiDaily = pgTable(
  'analytics_kpi_daily',
  {
    id: id(),
    date: date('date').notNull(),
    metricKey: varchar('metric_key', { length: 100 }).notNull(),
    brandId: uuid('brand_id'),
    dimensionKey: varchar('dimension_key', { length: 100 }).notNull().default('_'),
    dimensionValue: varchar('dimension_value', { length: 255 }).notNull().default('_'),
    value: numeric('value', { precision: 18, scale: 4 }).notNull().default('0'),
    ...metadataColumn,
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_analytics_kpi_daily').on(
      table.date,
      table.metricKey,
      table.dimensionKey,
      table.dimensionValue,
    ),
    index('idx_analytics_kpi_date').on(table.date),
    index('idx_analytics_kpi_metric').on(table.metricKey, table.date),
    index('idx_analytics_kpi_brand').on(table.brandId, table.date),
  ],
);

/** Phase 15.3 — config-driven custom report definitions */
export const analyticsReportDefinitions = pgTable(
  'analytics_report_definitions',
  {
    id: id(),
    slug: varchar('slug', { length: 120 }).notNull().unique(),
    name: varchar('name', { length: 255 }).notNull(),
    description: text('description'),
    /** Config: metrics[], dimensions[], filters{}, sort{}, visualization */
    config: metadataColumn.metadata,
    createdBy: uuid('created_by'),
    isSystem: boolean('is_system').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    ...metadataColumn,
    ...timestamps,
  },
  (table) => [
    index('idx_analytics_report_active').on(table.isActive),
    index('idx_analytics_report_created_by').on(table.createdBy),
  ],
);

/** Phase 15.3 — saved report instances (user bookmarks of a definition + params) */
export const analyticsSavedReports = pgTable(
  'analytics_saved_reports',
  {
    id: id(),
    reportDefinitionId: uuid('report_definition_id')
      .notNull()
      .references(() => analyticsReportDefinitions.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 255 }).notNull(),
    adminUserId: uuid('admin_user_id').notNull(),
    params: metadataColumn.metadata,
    ...timestamps,
  },
  (table) => [
    index('idx_analytics_saved_admin').on(table.adminUserId),
    index('idx_analytics_saved_report').on(table.reportDefinitionId),
  ],
);

/** Phase 15.3 — scheduled report delivery */
export const analyticsScheduledReports = pgTable(
  'analytics_scheduled_reports',
  {
    id: id(),
    reportDefinitionId: uuid('report_definition_id')
      .notNull()
      .references(() => analyticsReportDefinitions.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 255 }).notNull(),
    cronExpression: varchar('cron_expression', { length: 100 }).notNull().default('0 8 * * 1'),
    timezone: varchar('timezone', { length: 64 }).notNull().default('Asia/Kolkata'),
    format: varchar('format', { length: 20 }).notNull().default('csv'),
    recipients: metadataColumn.metadata,
    params: metadataColumn.metadata,
    isActive: boolean('is_active').notNull().default(true),
    lastRunAt: timestamp('last_run_at', { withTimezone: true }),
    nextRunAt: timestamp('next_run_at', { withTimezone: true }),
    createdBy: uuid('created_by'),
    ...timestamps,
  },
  (table) => [
    index('idx_analytics_scheduled_active').on(table.isActive, table.nextRunAt),
    index('idx_analytics_scheduled_report').on(table.reportDefinitionId),
  ],
);

/** Phase 15.3 — export job center */
export const analyticsExportJobs = pgTable(
  'analytics_export_jobs',
  {
    id: id(),
    jobType: varchar('job_type', { length: 50 }).notNull().default('report'),
    reportDefinitionId: uuid('report_definition_id').references(() => analyticsReportDefinitions.id, {
      onDelete: 'set null',
    }),
    format: varchar('format', { length: 20 }).notNull().default('csv'),
    status: varchar('status', { length: 30 }).notNull().default('pending'),
    params: metadataColumn.metadata,
    resultMeta: metadataColumn.metadata,
    errorMessage: text('error_message'),
    requestedBy: uuid('requested_by'),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index('idx_analytics_export_status').on(table.status, table.createdAt),
    index('idx_analytics_export_requester').on(table.requestedBy),
  ],
);

/** Phase 15.4 — forecast runs + series */
export const analyticsForecasts = pgTable(
  'analytics_forecasts',
  {
    id: id(),
    forecastType: varchar('forecast_type', { length: 50 }).notNull(),
    horizonDays: integer('horizon_days').notNull().default(30),
    model: varchar('model', { length: 50 }).notNull().default('moving_average'),
    status: varchar('status', { length: 30 }).notNull().default('ready'),
    brandId: uuid('brand_id'),
    /** Historical + predicted points: [{date, actual?, predicted, lower?, upper?}] */
    series: metadataColumn.metadata,
    summary: metadataColumn.metadata,
    generatedAt: timestamp('generated_at', { withTimezone: true }).notNull().defaultNow(),
    ...timestamps,
  },
  (table) => [
    index('idx_analytics_forecast_type').on(table.forecastType, table.generatedAt),
    index('idx_analytics_forecast_brand').on(table.brandId),
  ],
);

/** Phase 15.5 — AI-generated business insights */
export const analyticsInsights = pgTable(
  'analytics_insights',
  {
    id: id(),
    insightType: varchar('insight_type', { length: 50 }).notNull(),
    title: varchar('title', { length: 255 }).notNull(),
    summary: text('summary').notNull(),
    recommendations: metadataColumn.metadata,
    metricsSnapshot: metadataColumn.metadata,
    status: varchar('status', { length: 30 }).notNull().default('ready'),
    correlationId: varchar('correlation_id', { length: 100 }),
    model: varchar('model', { length: 100 }),
    provider: varchar('provider', { length: 50 }),
    feedback: varchar('feedback', { length: 30 }),
    feedbackNote: text('feedback_note'),
    generatedBy: uuid('generated_by'),
    brandId: uuid('brand_id'),
    ...metadataColumn,
    ...timestamps,
  },
  (table) => [
    index('idx_analytics_insights_type').on(table.insightType, table.createdAt),
    index('idx_analytics_insights_status').on(table.status),
  ],
);

/** Phase 15.6 — config-driven alert rules (never hardcode thresholds in UI) */
export const analyticsAlertRules = pgTable(
  'analytics_alert_rules',
  {
    id: id(),
    slug: varchar('slug', { length: 120 }).notNull().unique(),
    name: varchar('name', { length: 255 }).notNull(),
    description: text('description'),
    alertType: varchar('alert_type', { length: 50 }).notNull(),
    metricKey: varchar('metric_key', { length: 100 }).notNull(),
    operator: varchar('operator', { length: 20 }).notNull().default('lt'),
    threshold: numeric('threshold', { precision: 18, scale: 4 }).notNull(),
    windowHours: integer('window_hours').notNull().default(24),
    severity: varchar('severity', { length: 20 }).notNull().default('warning'),
    cooldownMinutes: integer('cooldown_minutes').notNull().default(360),
    isActive: boolean('is_active').notNull().default(true),
    ...metadataColumn,
    ...timestamps,
  },
  (table) => [
    index('idx_analytics_alert_rules_active').on(table.isActive, table.alertType),
  ],
);

/** Phase 15.6 — fired alert instances */
export const analyticsAlertEvents = pgTable(
  'analytics_alert_events',
  {
    id: id(),
    ruleId: uuid('rule_id').references(() => analyticsAlertRules.id, { onDelete: 'set null' }),
    alertType: varchar('alert_type', { length: 50 }).notNull(),
    severity: varchar('severity', { length: 20 }).notNull().default('warning'),
    title: varchar('title', { length: 255 }).notNull(),
    message: text('message').notNull(),
    metricKey: varchar('metric_key', { length: 100 }),
    metricValue: numeric('metric_value', { precision: 18, scale: 4 }),
    threshold: numeric('threshold', { precision: 18, scale: 4 }),
    status: varchar('status', { length: 30 }).notNull().default('open'),
    acknowledgedBy: uuid('acknowledged_by'),
    acknowledgedAt: timestamp('acknowledged_at', { withTimezone: true }),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    ...metadataColumn,
    ...timestamps,
  },
  (table) => [
    index('idx_analytics_alert_events_status').on(table.status, table.createdAt),
    index('idx_analytics_alert_events_type').on(table.alertType, table.createdAt),
    index('idx_analytics_alert_events_rule').on(table.ruleId),
  ],
);

/** Phase 15.6 — background aggregation run audit */
export const analyticsAggregationRuns = pgTable(
  'analytics_aggregation_runs',
  {
    id: id(),
    runType: varchar('run_type', { length: 50 }).notNull(),
    status: varchar('status', { length: 30 }).notNull().default('running'),
    fromDate: date('from_date'),
    toDate: date('to_date'),
    rowsTouched: integer('rows_touched').notNull().default(0),
    durationMs: integer('duration_ms'),
    errorMessage: text('error_message'),
    ...metadataColumn,
    ...timestamps,
  },
  (table) => [
    index('idx_analytics_agg_runs_type').on(table.runType, table.createdAt),
    index('idx_analytics_agg_runs_status').on(table.status),
  ],
);
