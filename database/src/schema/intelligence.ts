import {
  pgTable,
  varchar,
  text,
  boolean,
  integer,
  uuid,
  jsonb,
  timestamp,
  index,
} from 'drizzle-orm/pg-core';
import { id, timestamps } from './_shared';
import { adminUsers } from './auth';

export const productRelationshipRules = pgTable(
  'product_relationship_rules',
  {
    id: id(),
    relationType: varchar('relation_type', { length: 50 }).notNull(),
    strategy: varchar('strategy', { length: 50 }).notNull(),
    priority: integer('priority').notNull().default(0),
    maxResults: integer('max_results').notNull().default(8),
    isActive: boolean('is_active').notNull().default(true),
    config: jsonb('config').notNull().default({}),
    ...timestamps,
  },
  (table) => [index('idx_product_relationship_rules_type').on(table.relationType, table.priority)],
);

export const importExportJobs = pgTable(
  'import_export_jobs',
  {
    id: id(),
    jobType: varchar('job_type', { length: 20 }).notNull(),
    format: varchar('format', { length: 10 }).notNull().default('csv'),
    status: varchar('status', { length: 30 }).notNull().default('pending'),
    fileKey: text('file_key'),
    columnMapping: jsonb('column_mapping').notNull().default({}),
    filters: jsonb('filters').notNull().default({}),
    totalRows: integer('total_rows').notNull().default(0),
    processed: integer('processed').notNull().default(0),
    failed: integer('failed').notNull().default(0),
    errorReport: jsonb('error_report').notNull().default([]),
    rollbackSnapshotId: uuid('rollback_snapshot_id'),
    createdBy: uuid('created_by').references(() => adminUsers.id),
    startedAt: timestamp('started_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index('idx_import_export_jobs_status').on(table.status, table.createdAt),
    index('idx_import_export_jobs_created_by').on(table.createdBy),
  ],
);
