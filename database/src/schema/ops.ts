import {
  pgTable,
  varchar,
  text,
  integer,
  bigint,
  boolean,
  jsonb,
  timestamp,
  uuid,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { id, timestamps } from './_shared';

/** Document 020 — Enterprise Production, DevOps & Platform Operations */

export const opsEnvironments = pgTable(
  'ops_environments',
  {
    id: id(),
    slug: varchar('slug', { length: 40 }).notNull(),
    name: varchar('name', { length: 80 }).notNull(),
    tier: varchar('tier', { length: 40 }).notNull(),
    webUrl: text('web_url'),
    adminUrl: text('admin_url'),
    apiUrl: text('api_url'),
    isActive: boolean('is_active').notNull().default(true),
    config: jsonb('config').$type<Record<string, unknown>>().notNull().default({}),
    ...timestamps,
  },
  (table) => [uniqueIndex('uq_ops_environments_slug').on(table.slug)],
);

export const opsDeployments = pgTable(
  'ops_deployments',
  {
    id: id(),
    environment: varchar('environment', { length: 40 }).notNull(),
    service: varchar('service', { length: 40 }).notNull(),
    strategy: varchar('strategy', { length: 40 }).notNull().default('rolling'),
    status: varchar('status', { length: 30 }).notNull().default('pending'),
    version: varchar('version', { length: 120 }),
    commitSha: varchar('commit_sha', { length: 64 }),
    branch: varchar('branch', { length: 120 }),
    imageTag: varchar('image_tag', { length: 255 }),
    triggeredBy: varchar('triggered_by', { length: 120 }),
    triggerSource: varchar('trigger_source', { length: 40 }).notNull().default('ci'),
    startedAt: timestamp('started_at', { withTimezone: true }),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    durationMs: integer('duration_ms'),
    previousDeploymentId: uuid('previous_deployment_id'),
    rollbackOf: uuid('rollback_of'),
    verification: jsonb('verification').$type<Record<string, unknown>>().notNull().default({}),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    ...timestamps,
  },
  (table) => [
    index('idx_ops_deployments_env').on(table.environment),
    index('idx_ops_deployments_status').on(table.status),
    index('idx_ops_deployments_created').on(table.createdAt),
  ],
);

export const opsBackupJobs = pgTable(
  'ops_backup_jobs',
  {
    id: id(),
    backupType: varchar('backup_type', { length: 40 }).notNull(),
    environment: varchar('environment', { length: 40 }).notNull(),
    status: varchar('status', { length: 30 }).notNull().default('pending'),
    schedule: varchar('schedule', { length: 40 }),
    storageUri: text('storage_uri'),
    sizeBytes: bigint('size_bytes', { mode: 'number' }),
    checksum: varchar('checksum', { length: 128 }),
    verified: boolean('verified').notNull().default(false),
    startedAt: timestamp('started_at', { withTimezone: true }),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    errorMessage: text('error_message'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    ...timestamps,
  },
  (table) => [
    index('idx_ops_backups_type').on(table.backupType),
    index('idx_ops_backups_status').on(table.status),
    index('idx_ops_backups_created').on(table.createdAt),
  ],
);

export const opsIncidents = pgTable(
  'ops_incidents',
  {
    id: id(),
    title: varchar('title', { length: 255 }).notNull(),
    severity: varchar('severity', { length: 20 }).notNull().default('medium'),
    status: varchar('status', { length: 30 }).notNull().default('open'),
    service: varchar('service', { length: 80 }),
    environment: varchar('environment', { length: 40 }),
    detectedAt: timestamp('detected_at', { withTimezone: true }).notNull().defaultNow(),
    acknowledgedAt: timestamp('acknowledged_at', { withTimezone: true }),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    rootCause: text('root_cause'),
    postMortem: text('post_mortem'),
    timeline: jsonb('timeline').$type<Array<Record<string, unknown>>>().notNull().default([]),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    ...timestamps,
  },
  (table) => [
    index('idx_ops_incidents_status').on(table.status),
    index('idx_ops_incidents_severity').on(table.severity),
  ],
);

export const opsAlerts = pgTable(
  'ops_alerts',
  {
    id: id(),
    alertKey: varchar('alert_key', { length: 120 }).notNull(),
    title: varchar('title', { length: 255 }).notNull(),
    severity: varchar('severity', { length: 20 }).notNull().default('warning'),
    status: varchar('status', { length: 30 }).notNull().default('firing'),
    service: varchar('service', { length: 80 }),
    environment: varchar('environment', { length: 40 }),
    message: text('message'),
    fingerprint: varchar('fingerprint', { length: 64 }),
    firedAt: timestamp('fired_at', { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    ...timestamps,
  },
  (table) => [
    index('idx_ops_alerts_status').on(table.status),
    index('idx_ops_alerts_key').on(table.alertKey),
  ],
);

export const opsHealthSnapshots = pgTable(
  'ops_health_snapshots',
  {
    id: id(),
    environment: varchar('environment', { length: 40 }).notNull(),
    overallStatus: varchar('overall_status', { length: 30 }).notNull(),
    checks: jsonb('checks').$type<Record<string, unknown>>().notNull().default({}),
    latencyMs: integer('latency_ms'),
    ...timestamps,
  },
  (table) => [
    index('idx_ops_health_env').on(table.environment),
    index('idx_ops_health_created').on(table.createdAt),
  ],
);
