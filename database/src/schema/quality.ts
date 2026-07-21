import {
  pgTable,
  varchar,
  text,
  integer,
  numeric,
  boolean,
  jsonb,
  timestamp,
  uuid,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { id, timestamps } from './_shared';
import { adminUsers } from './auth';

/** Document 019 — Enterprise Quality Engineering & Testing Platform */

export const qualityTestSuites = pgTable(
  'quality_test_suites',
  {
    id: id(),
    slug: varchar('slug', { length: 80 }).notNull(),
    name: varchar('name', { length: 120 }).notNull(),
    suiteType: varchar('suite_type', { length: 40 }).notNull(),
    command: text('command'),
    module: varchar('module', { length: 80 }),
    isActive: boolean('is_active').notNull().default(true),
    config: jsonb('config').$type<Record<string, unknown>>().notNull().default({}),
    ...timestamps,
  },
  (table) => [uniqueIndex('uq_quality_suites_slug').on(table.slug)],
);

export const qualityTestRuns = pgTable(
  'quality_test_runs',
  {
    id: id(),
    suiteId: uuid('suite_id').references(() => qualityTestSuites.id, { onDelete: 'set null' }),
    suiteSlug: varchar('suite_slug', { length: 80 }).notNull(),
    suiteType: varchar('suite_type', { length: 40 }).notNull(),
    status: varchar('status', { length: 30 }).notNull().default('queued'),
    triggerSource: varchar('trigger_source', { length: 40 }).notNull().default('manual'),
    commitSha: varchar('commit_sha', { length: 64 }),
    branch: varchar('branch', { length: 120 }),
    passed: integer('passed').notNull().default(0),
    failed: integer('failed').notNull().default(0),
    skipped: integer('skipped').notNull().default(0),
    durationMs: integer('duration_ms'),
    coveragePct: numeric('coverage_pct', { precision: 5, scale: 2 }),
    report: jsonb('report').$type<Record<string, unknown>>().notNull().default({}),
    startedAt: timestamp('started_at', { withTimezone: true }),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    triggeredBy: uuid('triggered_by').references(() => adminUsers.id),
    ...timestamps,
  },
  (table) => [
    index('idx_quality_runs_suite').on(table.suiteSlug),
    index('idx_quality_runs_status').on(table.status),
    index('idx_quality_runs_created').on(table.createdAt),
  ],
);

export const qualityCoverageSnapshots = pgTable(
  'quality_coverage_snapshots',
  {
    id: id(),
    scope: varchar('scope', { length: 80 }).notNull(),
    linesPct: numeric('lines_pct', { precision: 5, scale: 2 }).notNull(),
    branchesPct: numeric('branches_pct', { precision: 5, scale: 2 }),
    functionsPct: numeric('functions_pct', { precision: 5, scale: 2 }),
    statementsPct: numeric('statements_pct', { precision: 5, scale: 2 }),
    thresholdPct: numeric('threshold_pct', { precision: 5, scale: 2 }).notNull().default('70'),
    passedGate: boolean('passed_gate').notNull().default(false),
    details: jsonb('details').$type<Record<string, unknown>>().notNull().default({}),
    commitSha: varchar('commit_sha', { length: 64 }),
    ...timestamps,
  },
  (table) => [index('idx_quality_coverage_scope').on(table.scope)],
);

export const qualityGateResults = pgTable(
  'quality_gate_results',
  {
    id: id(),
    gateName: varchar('gate_name', { length: 80 }).notNull(),
    status: varchar('status', { length: 30 }).notNull(),
    score: numeric('score', { precision: 5, scale: 2 }),
    blocking: boolean('blocking').notNull().default(true),
    checks: jsonb('checks').$type<Record<string, unknown>>().notNull().default({}),
    commitSha: varchar('commit_sha', { length: 64 }),
    branch: varchar('branch', { length: 120 }),
    ...timestamps,
  },
  (table) => [index('idx_quality_gates_created').on(table.createdAt)],
);

export const qualityDefects = pgTable(
  'quality_defects',
  {
    id: id(),
    title: varchar('title', { length: 255 }).notNull(),
    severity: varchar('severity', { length: 20 }).notNull().default('medium'),
    status: varchar('status', { length: 30 }).notNull().default('open'),
    module: varchar('module', { length: 80 }),
    source: varchar('source', { length: 80 }),
    linkedTestSlug: varchar('linked_test_slug', { length: 80 }),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index('idx_quality_defects_status').on(table.status),
    index('idx_quality_defects_module').on(table.module),
  ],
);

export const qualityBudgets = pgTable(
  'quality_budgets',
  {
    id: id(),
    slug: varchar('slug', { length: 80 }).notNull(),
    name: varchar('name', { length: 120 }).notNull(),
    metricType: varchar('metric_type', { length: 50 }).notNull(),
    targetValue: numeric('target_value', { precision: 12, scale: 2 }).notNull(),
    unit: varchar('unit', { length: 20 }).notNull().default('pct'),
    isActive: boolean('is_active').notNull().default(true),
    ...timestamps,
  },
  (table) => [uniqueIndex('uq_quality_budgets_slug').on(table.slug)],
);

export const qualityContracts = pgTable(
  'quality_contracts',
  {
    id: id(),
    slug: varchar('slug', { length: 80 }).notNull(),
    name: varchar('name', { length: 120 }).notNull(),
    consumer: varchar('consumer', { length: 80 }).notNull(),
    provider: varchar('provider', { length: 80 }).notNull(),
    schema: jsonb('schema').$type<Record<string, unknown>>().notNull().default({}),
    lastStatus: varchar('last_status', { length: 30 }).default('unknown'),
    lastCheckedAt: timestamp('last_checked_at', { withTimezone: true }),
    isActive: boolean('is_active').notNull().default(true),
    ...timestamps,
  },
  (table) => [uniqueIndex('uq_quality_contracts_slug').on(table.slug)],
);
