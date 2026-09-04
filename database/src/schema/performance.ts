import {
  pgTable,
  varchar,
  text,
  integer,
  numeric,
  boolean,
  jsonb,
  timestamp,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { id, timestamps } from './_shared';

/** Document 017 — Enterprise Performance Engineering Platform */

export const performanceMetricSnapshots = pgTable(
  'performance_metric_snapshots',
  {
    id: id(),
    metricType: varchar('metric_type', { length: 80 }).notNull(),
    namespace: varchar('namespace', { length: 80 }),
    value: numeric('value', { precision: 18, scale: 4 }).notNull(),
    unit: varchar('unit', { length: 20 }).notNull().default('ms'),
    dimensions: jsonb('dimensions').$type<Record<string, unknown>>().notNull().default({}),
    capturedAt: timestamp('captured_at', { withTimezone: true }).notNull().defaultNow(),
    ...timestamps,
  },
  (table) => [
    index('idx_perf_metrics_type_captured').on(table.metricType, table.capturedAt),
    index('idx_perf_metrics_namespace').on(table.namespace),
  ],
);

export const performanceBenchmarkRuns = pgTable(
  'performance_benchmark_runs',
  {
    id: id(),
    benchmarkType: varchar('benchmark_type', { length: 80 }).notNull(),
    status: varchar('status', { length: 30 }).notNull().default('pending'),
    target: varchar('target', { length: 255 }),
    durationMs: integer('duration_ms'),
    result: jsonb('result').$type<Record<string, unknown>>().notNull().default({}),
    errorMessage: text('error_message'),
    startedAt: timestamp('started_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index('idx_perf_benchmarks_type').on(table.benchmarkType),
    index('idx_perf_benchmarks_status').on(table.status),
  ],
);

export const performanceBudgets = pgTable(
  'performance_budgets',
  {
    id: id(),
    slug: varchar('slug', { length: 80 }).notNull(),
    name: varchar('name', { length: 120 }).notNull(),
    metricType: varchar('metric_type', { length: 80 }).notNull(),
    targetValue: numeric('target_value', { precision: 18, scale: 4 }).notNull(),
    unit: varchar('unit', { length: 20 }).notNull().default('ms'),
    isActive: boolean('is_active').notNull().default(true),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    ...timestamps,
  },
  (table) => [uniqueIndex('uq_perf_budgets_slug').on(table.slug)],
);

export const performanceSlowQueries = pgTable(
  'performance_slow_queries',
  {
    id: id(),
    queryHash: varchar('query_hash', { length: 64 }).notNull(),
    queryPreview: text('query_preview').notNull(),
    durationMs: integer('duration_ms').notNull(),
    sourceModule: varchar('source_module', { length: 80 }),
    route: varchar('route', { length: 255 }),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    capturedAt: timestamp('captured_at', { withTimezone: true }).notNull().defaultNow(),
    ...timestamps,
  },
  (table) => [
    index('idx_perf_slow_queries_captured').on(table.capturedAt),
    index('idx_perf_slow_queries_hash').on(table.queryHash),
  ],
);

export const performanceCacheInvalidations = pgTable(
  'performance_cache_invalidations',
  {
    id: id(),
    namespace: varchar('namespace', { length: 80 }).notNull(),
    pattern: varchar('pattern', { length: 255 }).notNull(),
    keysDeleted: integer('keys_deleted').notNull().default(0),
    triggeredBy: varchar('triggered_by', { length: 120 }),
    actorId: varchar('actor_id', { length: 36 }),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    ...timestamps,
  },
  (table) => [index('idx_perf_cache_inv_namespace').on(table.namespace)],
);

/**
 * Browser-side failures reported by the storefront (uncaught errors,
 * unhandled rejections, route error boundaries, React hydration errors).
 * One row per report; `fingerprint` groups the same failure across users so
 * the admin overview can answer "what, where, how often".
 */
export const performanceClientErrors = pgTable(
  'performance_client_errors',
  {
    id: id(),
    fingerprint: varchar('fingerprint', { length: 64 }).notNull(),
    message: varchar('message', { length: 500 }).notNull(),
    source: varchar('source', { length: 40 }).notNull().default('window'),
    path: varchar('path', { length: 255 }),
    digest: varchar('digest', { length: 64 }),
    stack: text('stack'),
    userAgent: varchar('user_agent', { length: 255 }),
    capturedAt: timestamp('captured_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_perf_client_errors_captured').on(table.capturedAt),
    index('idx_perf_client_errors_fingerprint').on(table.fingerprint, table.capturedAt),
  ],
);
