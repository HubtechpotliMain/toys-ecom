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
import { users } from './auth';

export const emailQueue = pgTable(
  'email_queue',
  {
    id: id(),
    toEmail: varchar('to_email', { length: 255 }).notNull(),
    subject: varchar('subject', { length: 500 }).notNull(),
    bodyHtml: text('body_html'),
    bodyText: text('body_text'),
    templateSlug: varchar('template_slug', { length: 100 }),
    templateData: jsonb('template_data'),
    status: varchar('status', { length: 20 }).notNull().default('pending'),
    attempts: integer('attempts').notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(3),
    scheduledAt: timestamp('scheduled_at', { withTimezone: true }),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    lastError: text('last_error'),
    ...timestamps,
  },
  (table) => [
    index('idx_email_queue_status').on(table.status, table.scheduledAt),
    index('idx_email_queue_to').on(table.toEmail),
  ],
);

export const smsQueue = pgTable(
  'sms_queue',
  {
    id: id(),
    toPhone: varchar('to_phone', { length: 20 }).notNull(),
    message: text('message').notNull(),
    templateSlug: varchar('template_slug', { length: 100 }),
    templateData: jsonb('template_data'),
    status: varchar('status', { length: 20 }).notNull().default('pending'),
    attempts: integer('attempts').notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(3),
    scheduledAt: timestamp('scheduled_at', { withTimezone: true }),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    lastError: text('last_error'),
    ...timestamps,
  },
  (table) => [index('idx_sms_queue_status').on(table.status, table.scheduledAt)],
);

export const whatsappQueue = pgTable(
  'whatsapp_queue',
  {
    id: id(),
    toPhone: varchar('to_phone', { length: 20 }).notNull(),
    message: text('message').notNull(),
    templateSlug: varchar('template_slug', { length: 100 }),
    templateData: jsonb('template_data'),
    status: varchar('status', { length: 20 }).notNull().default('pending'),
    attempts: integer('attempts').notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(3),
    scheduledAt: timestamp('scheduled_at', { withTimezone: true }),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    lastError: text('last_error'),
    ...timestamps,
  },
  (table) => [index('idx_whatsapp_queue_status').on(table.status, table.scheduledAt)],
);

export const pushNotifications = pgTable(
  'push_notifications',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: varchar('title', { length: 255 }).notNull(),
    body: text('body').notNull(),
    data: jsonb('data'),
    status: varchar('status', { length: 20 }).notNull().default('pending'),
    attempts: integer('attempts').notNull().default(0),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    lastError: text('last_error'),
    ...timestamps,
  },
  (table) => [
    index('idx_push_notifications_user').on(table.userId),
    index('idx_push_notifications_status').on(table.status),
  ],
);

export const notificationTemplates = pgTable(
  'notification_templates',
  {
    id: id(),
    channel: varchar('channel', { length: 20 }).notNull(),
    slug: varchar('slug', { length: 100 }).notNull(),
    subject: varchar('subject', { length: 500 }),
    bodyTemplate: text('body_template').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    ...timestamps,
  },
  (table) => [
    index('idx_notification_templates_channel').on(table.channel, table.slug),
  ],
);
