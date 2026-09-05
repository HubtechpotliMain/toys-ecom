import {
  pgTable,
  varchar,
  text,
  boolean,
  uuid,
  jsonb,
  timestamp,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';
import { id, timestamps, metadataColumn } from './_shared';
import { users } from './auth';

export const customerPreferences = pgTable(
  'customer_preferences',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: 'cascade' }),
    preferredAgeRanges: jsonb('preferred_age_ranges'),
    notificationEmail: boolean('notification_email').notNull().default(true),
    notificationSms: boolean('notification_sms').notNull().default(false),
    notificationWhatsapp: boolean('notification_whatsapp').notNull().default(false),
    notificationPush: boolean('notification_push').notNull().default(false),
    marketingEmail: boolean('marketing_email').notNull().default(false),
    /** Consent for promotional push. Transactional pushes never depend on it. */
    marketingPush: boolean('marketing_push').notNull().default(false),
    language: varchar('language', { length: 10 }).notNull().default('en'),
    currency: varchar('currency', { length: 10 }).notNull().default('INR'),
    theme: varchar('theme', { length: 30 }).notNull().default('system'),
    accessibility: jsonb('accessibility').$type<Record<string, unknown>>().notNull().default({}),
    favoriteCategoryIds: jsonb('favorite_category_ids').$type<string[]>().notNull().default([]),
    favoriteBrandIds: jsonb('favorite_brand_ids').$type<string[]>().notNull().default([]),
    notificationLowStock: boolean('notification_low_stock').notNull().default(true),
    notificationPriceDrop: boolean('notification_price_drop').notNull().default(true),
    notificationBackInStock: boolean('notification_back_in_stock').notNull().default(true),
    ...timestamps,
  },
  (table) => [index('idx_customer_preferences_user').on(table.userId)],
);

export const customerActivity = pgTable(
  'customer_activity',
  {
    id: id(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    guestId: varchar('guest_id', { length: 255 }),
    activityType: varchar('activity_type', { length: 50 }).notNull(),
    entityType: varchar('entity_type', { length: 50 }),
    entityId: uuid('entity_id'),
    ...metadataColumn,
    createdAt: timestamps.createdAt,
  },
  (table) => [
    index('idx_customer_activity_user').on(table.userId, table.createdAt),
    index('idx_customer_activity_type').on(table.activityType, table.createdAt),
  ],
);

export const savedPaymentMethods = pgTable(
  'saved_payment_methods',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    provider: varchar('provider', { length: 50 }).notNull().default('cashfree'),
    tokenReference: varchar('token_reference', { length: 255 }).notNull(),
    lastFour: varchar('last_four', { length: 4 }),
    cardBrand: varchar('card_brand', { length: 20 }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    isDefault: boolean('is_default').notNull().default(false),
    ...timestamps,
    ...metadataColumn,
  },
  (table) => [index('idx_saved_payment_methods_user').on(table.userId)],
);
