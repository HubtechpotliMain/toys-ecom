import {
  pgTable,
  varchar,
  text,
  boolean,
  uuid,
  jsonb,
  index,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';
import { id, timestamps } from './_shared';
import { users } from './auth';
import { adminUsers } from './auth';

export const supportTickets = pgTable(
  'support_tickets',
  {
    id: id(),
    ticketNumber: varchar('ticket_number', { length: 20 }).notNull().unique(),
    userId: uuid('user_id').references(() => users.id),
    email: varchar('email', { length: 255 }).notNull(),
    subject: varchar('subject', { length: 255 }).notNull(),
    status: varchar('status', { length: 30 }).notNull().default('open'),
    priority: varchar('priority', { length: 20 }).notNull().default('medium'),
    assignedTo: uuid('assigned_to').references(() => adminUsers.id),
    ...timestamps,
  },
  (table) => [
    index('idx_support_tickets_user').on(table.userId),
    index('idx_support_tickets_status').on(table.status),
  ],
);

export const ticketMessages = pgTable(
  'ticket_messages',
  {
    id: id(),
    ticketId: uuid('ticket_id')
      .notNull()
      .references(() => supportTickets.id, { onDelete: 'cascade' }),
    senderType: varchar('sender_type', { length: 20 }).notNull(),
    senderId: uuid('sender_id'),
    message: text('message').notNull(),
    attachments: jsonb('attachments'),
    ...timestamps,
  },
  (table) => [index('idx_ticket_messages_ticket').on(table.ticketId)],
);

/**
 * Append-only audit trail. Migration 0071 installs a BEFORE UPDATE OR DELETE
 * trigger that raises an exception, so no application path — Super Admin
 * included — can rewrite or erase history. There is deliberately no
 * `audit:write` / `audit:delete` permission and no update/delete endpoint.
 *
 * Actor email and role are SNAPSHOTS taken at write time: the account may
 * later be renamed, re-roled or deleted, and the record must still say who
 * did it and with what authority.
 */
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: id(),
    adminUserId: uuid('admin_user_id').references(() => adminUsers.id),
    actorEmail: varchar('actor_email', { length: 255 }),
    actorRole: varchar('actor_role', { length: 50 }),
    /** The admin acted UPON, when different from the actor (role change, 2FA reset…). */
    targetAdminId: uuid('target_admin_id'),
    action: varchar('action', { length: 100 }).notNull(),
    entityType: varchar('entity_type', { length: 50 }).notNull(),
    entityId: uuid('entity_id'),
    oldValues: jsonb('old_values'),
    newValues: jsonb('new_values'),
    ipAddress: varchar('ip_address', { length: 45 }),
    userAgent: text('user_agent'),
    /** Correlation id from `requestIdMiddleware`, tying a burst of writes to one action. */
    requestId: varchar('request_id', { length: 64 }),
    /** The device session the action was performed from. */
    sessionId: uuid('session_id'),
    /** `success` | `denied` | `error` — denials are the best intrusion signal we have. */
    outcome: varchar('outcome', { length: 16 }).notNull().default('success'),
    module: varchar('module', { length: 50 }),
    reason: text('reason'),
    ...timestamps,
  },
  (table) => [
    index('idx_audit_logs_admin').on(table.adminUserId),
    index('idx_audit_logs_entity').on(table.entityType, table.entityId),
    index('idx_audit_logs_created').on(table.createdAt),
    index('idx_audit_logs_action').on(table.action),
    index('idx_audit_logs_target').on(table.targetAdminId),
  ],
);

export const activityLogs = pgTable(
  'activity_logs',
  {
    id: id(),
    userId: uuid('user_id').references(() => users.id),
    action: varchar('action', { length: 100 }).notNull(),
    entityType: varchar('entity_type', { length: 50 }),
    entityId: uuid('entity_id'),
    metadata: jsonb('metadata'),
    ipAddress: varchar('ip_address', { length: 45 }),
    ...timestamps,
  },
  (table) => [
    index('idx_activity_logs_user').on(table.userId),
    index('idx_activity_logs_created').on(table.createdAt),
  ],
);

export const settings = pgTable('settings', {
  id: id(),
  key: varchar('key', { length: 100 }).notNull().unique(),
  value: text('value').notNull(),
  type: varchar('type', { length: 20 }).notNull().default('string'),
  description: text('description'),
  isPublic: boolean('is_public').notNull().default(false),
  ...timestamps,
});

export const featureFlags = pgTable('feature_flags', {
  id: id(),
  key: varchar('key', { length: 100 }).notNull().unique(),
  name: varchar('name', { length: 255 }).notNull(),
  description: text('description'),
  isEnabled: boolean('is_enabled').notNull().default(false),
  config: jsonb('config'),
  ...timestamps,
});

export const supportTicketsRelations = relations(supportTickets, ({ many }) => ({
  messages: many(ticketMessages),
}));
