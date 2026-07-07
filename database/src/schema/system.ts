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

export const backgroundJobs = pgTable(
  'background_jobs',
  {
    id: id(),
    queue: varchar('queue', { length: 100 }).notNull(),
    payload: jsonb('payload').notNull().default({}),
    status: varchar('status', { length: 20 }).notNull().default('pending'),
    attempts: integer('attempts').notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(3),
    scheduledAt: timestamp('scheduled_at', { withTimezone: true }),
    startedAt: timestamp('started_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    lastError: text('last_error'),
    ...timestamps,
  },
  (table) => [
    index('idx_background_jobs_queue_status').on(table.queue, table.status),
    index('idx_background_jobs_scheduled').on(table.scheduledAt),
  ],
);

export const scheduledTasks = pgTable(
  'scheduled_tasks',
  {
    id: id(),
    name: varchar('name', { length: 100 }).notNull().unique(),
    cronExpression: varchar('cron_expression', { length: 100 }).notNull(),
    handler: varchar('handler', { length: 255 }).notNull(),
    config: jsonb('config'),
    isActive: boolean('is_active').notNull().default(true),
    lastRunAt: timestamp('last_run_at', { withTimezone: true }),
    nextRunAt: timestamp('next_run_at', { withTimezone: true }),
    ...timestamps,
  },
  (table) => [index('idx_scheduled_tasks_next_run').on(table.nextRunAt)],
);

export const entityChanges = pgTable(
  'entity_changes',
  {
    id: id(),
    entityType: varchar('entity_type', { length: 50 }).notNull(),
    entityId: uuid('entity_id').notNull(),
    changeType: varchar('change_type', { length: 20 }).notNull(),
    fieldChanges: jsonb('field_changes').notNull(),
    changedBy: uuid('changed_by'),
    ...timestamps,
  },
  (table) => [
    index('idx_entity_changes_entity').on(table.entityType, table.entityId),
    index('idx_entity_changes_created').on(table.createdAt),
  ],
);

export const errorLogs = pgTable(
  'error_logs',
  {
    id: id(),
    source: varchar('source', { length: 100 }).notNull(),
    message: text('message').notNull(),
    stackTrace: text('stack_trace'),
    context: jsonb('context'),
    severity: varchar('severity', { length: 20 }).notNull().default('error'),
    ...timestamps,
  },
  (table) => [
    index('idx_error_logs_source').on(table.source),
    index('idx_error_logs_created').on(table.createdAt),
  ],
);
