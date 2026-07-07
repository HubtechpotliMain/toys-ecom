import {
  pgTable,
  varchar,
  text,
  boolean,
  integer,
  uuid,
  jsonb,
  timestamp,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';
import { products } from './catalog';
import { id, timestamps } from './_shared';

export const productWorkflowEvents = pgTable(
  'product_workflow_events',
  {
    id: id(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    fromStatus: varchar('from_status', { length: 30 }),
    toStatus: varchar('to_status', { length: 30 }).notNull(),
    action: varchar('action', { length: 50 }).notNull(),
    notes: text('notes'),
    actorId: uuid('actor_id'),
    ipAddress: varchar('ip_address', { length: 45 }),
    userAgent: text('user_agent'),
    metadata: jsonb('metadata').notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_product_workflow_events_product').on(table.productId, table.createdAt)],
);

export const productVersions = pgTable(
  'product_versions',
  {
    id: id(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    versionNumber: integer('version_number').notNull(),
    snapshot: jsonb('snapshot').notNull().default({}).$type<Record<string, unknown>>(),
    changeSummary: text('change_summary'),
    reason: text('reason'),
    createdBy: uuid('created_by'),
    ipAddress: varchar('ip_address', { length: 45 }),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_product_versions_number').on(table.productId, table.versionNumber),
    index('idx_product_versions_product').on(table.productId, table.versionNumber),
  ],
);

export const productPublishSchedules = pgTable(
  'product_publish_schedules',
  {
    id: id(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    action: varchar('action', { length: 20 }).notNull(),
    scheduledAt: timestamp('scheduled_at', { withTimezone: true }).notNull(),
    status: varchar('status', { length: 20 }).notNull().default('pending'),
    backgroundJobId: uuid('background_job_id'),
    createdBy: uuid('created_by'),
    executedAt: timestamp('executed_at', { withTimezone: true }),
    errorMessage: text('error_message'),
    ...timestamps,
  },
  (table) => [index('idx_product_publish_schedules_due').on(table.status, table.scheduledAt)],
);

export const bulkOperations = pgTable(
  'bulk_operations',
  {
    id: id(),
    operationType: varchar('operation_type', { length: 50 }).notNull(),
    status: varchar('status', { length: 30 }).notNull().default('pending'),
    total: integer('total').notNull().default(0),
    processed: integer('processed').notNull().default(0),
    failed: integer('failed').notNull().default(0),
    payload: jsonb('payload').notNull().default({}),
    resultReport: jsonb('result_report'),
    createdBy: uuid('created_by'),
    startedAt: timestamp('started_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    ...timestamps,
  },
  (table) => [index('idx_bulk_operations_status').on(table.status, table.createdAt)],
);

export const bulkOperationItems = pgTable(
  'bulk_operation_items',
  {
    id: id(),
    bulkOperationId: uuid('bulk_operation_id')
      .notNull()
      .references(() => bulkOperations.id, { onDelete: 'cascade' }),
    entityType: varchar('entity_type', { length: 50 }).notNull().default('product'),
    entityId: uuid('entity_id').notNull(),
    status: varchar('status', { length: 20 }).notNull().default('pending'),
    errorMessage: text('error_message'),
    result: jsonb('result'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_bulk_operation_items_bulk').on(table.bulkOperationId, table.status)],
);

export const adminNotifications = pgTable(
  'admin_notifications',
  {
    id: id(),
    adminUserId: uuid('admin_user_id').notNull(),
    type: varchar('type', { length: 50 }).notNull(),
    title: varchar('title', { length: 255 }).notNull(),
    message: text('message').notNull(),
    linkUrl: text('link_url'),
    isRead: boolean('is_read').notNull().default(false),
    metadata: jsonb('metadata').default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_admin_notifications_user').on(table.adminUserId, table.isRead, table.createdAt)],
);
