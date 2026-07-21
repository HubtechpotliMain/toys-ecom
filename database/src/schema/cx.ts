import {
  pgTable,
  varchar,
  text,
  integer,
  numeric,
  uuid,
  boolean,
  jsonb,
  timestamp,
  index,
  uniqueIndex,
  date,
} from 'drizzle-orm/pg-core';
import { id, timestamps, metadataColumn } from './_shared';
import { users } from './auth';
import { products } from './catalog';

/**
 * Document 016 — Enterprise Customer Experience Platform
 * Unified profile + events + rules; composes wishlist/recs/AI via APIs.
 */

export const cxCustomerProfiles = pgTable(
  'cx_customer_profiles',
  {
    id: id(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
    guestId: varchar('guest_id', { length: 255 }),
    brandId: uuid('brand_id'),
    preferredCategoryIds: jsonb('preferred_category_ids').$type<string[]>().notNull().default([]),
    preferredBrandIds: jsonb('preferred_brand_ids').$type<string[]>().notNull().default([]),
    ageGroups: jsonb('age_groups').$type<string[]>().notNull().default([]),
    favoriteThemes: jsonb('favorite_themes').$type<string[]>().notNull().default([]),
    priceMin: numeric('price_min', { precision: 12, scale: 2 }),
    priceMax: numeric('price_max', { precision: 12, scale: 2 }),
    language: varchar('language', { length: 10 }).notNull().default('en'),
    currency: varchar('currency', { length: 10 }).notNull().default('INR'),
    region: varchar('region', { length: 50 }),
    loyaltyTier: varchar('loyalty_tier', { length: 30 }).notNull().default('bronze'),
    engagementScore: integer('engagement_score').notNull().default(0),
    personalizationScore: integer('personalization_score').notNull().default(0),
    consentPersonalization: boolean('consent_personalization').notNull().default(true),
    consentAnalytics: boolean('consent_analytics').notNull().default(true),
    consentMarketing: boolean('consent_marketing').notNull().default(false),
    lastActiveAt: timestamp('last_active_at', { withTimezone: true }),
    ...metadataColumn,
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_cx_profile_user').on(table.userId),
    index('idx_cx_profile_guest').on(table.guestId),
    index('idx_cx_profile_engagement').on(table.engagementScore),
  ],
);

export const cxBrowsingHistory = pgTable(
  'cx_browsing_history',
  {
    id: id(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    guestId: varchar('guest_id', { length: 255 }),
    entityType: varchar('entity_type', { length: 30 }).notNull(),
    entityId: varchar('entity_id', { length: 255 }).notNull(),
    entitySlug: varchar('entity_slug', { length: 255 }),
    label: varchar('label', { length: 255 }),
    viewedAt: timestamp('viewed_at', { withTimezone: true }).notNull().defaultNow(),
    ...metadataColumn,
  },
  (table) => [
    index('idx_cx_browse_user_time').on(table.userId, table.viewedAt),
    index('idx_cx_browse_guest_time').on(table.guestId, table.viewedAt),
    index('idx_cx_browse_entity').on(table.entityType, table.entityId),
  ],
);

export const cxRecentSearches = pgTable(
  'cx_recent_searches',
  {
    id: id(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    guestId: varchar('guest_id', { length: 255 }),
    query: varchar('query', { length: 500 }).notNull(),
    resultCount: integer('result_count'),
    searchedAt: timestamp('searched_at', { withTimezone: true }).notNull().defaultNow(),
    ...metadataColumn,
  },
  (table) => [
    index('idx_cx_searches_user').on(table.userId, table.searchedAt),
    index('idx_cx_searches_guest').on(table.guestId, table.searchedAt),
  ],
);

export const cxCompareSessions = pgTable(
  'cx_compare_sessions',
  {
    id: id(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    guestId: varchar('guest_id', { length: 255 }),
    shareToken: varchar('share_token', { length: 64 }),
    ...timestamps,
  },
  (table) => [
    index('idx_cx_compare_user').on(table.userId),
    index('idx_cx_compare_guest').on(table.guestId),
    uniqueIndex('uq_cx_compare_share').on(table.shareToken),
  ],
);

export const cxCompareItems = pgTable(
  'cx_compare_items',
  {
    id: id(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => cxCompareSessions.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    sortOrder: integer('sort_order').notNull().default(0),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_cx_compare_product').on(table.sessionId, table.productId),
    index('idx_cx_compare_items_session').on(table.sessionId),
  ],
);

export const cxSavedFilters = pgTable(
  'cx_saved_filters',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 120 }).notNull(),
    filterPayload: jsonb('filter_payload').$type<Record<string, unknown>>().notNull().default({}),
    isDefault: boolean('is_default').notNull().default(false),
    ...timestamps,
  },
  (table) => [index('idx_cx_saved_filters_user').on(table.userId)],
);

/** Configurable personalization / experience rules — never hardcode in UI */
export const cxExperienceRules = pgTable(
  'cx_experience_rules',
  {
    id: id(),
    slug: varchar('slug', { length: 100 }).notNull().unique(),
    name: varchar('name', { length: 255 }).notNull(),
    ruleType: varchar('rule_type', { length: 50 }).notNull(),
    priority: integer('priority').notNull().default(100),
    isActive: boolean('is_active').notNull().default(true),
    conditions: jsonb('conditions').$type<Record<string, unknown>>().notNull().default({}),
    actions: jsonb('actions').$type<Record<string, unknown>>().notNull().default({}),
    brandId: uuid('brand_id'),
    ...metadataColumn,
    ...timestamps,
  },
  (table) => [
    index('idx_cx_rules_type_active').on(table.ruleType, table.isActive),
    index('idx_cx_rules_priority').on(table.priority),
  ],
);

export const cxSmartCollections = pgTable(
  'cx_smart_collections',
  {
    id: id(),
    slug: varchar('slug', { length: 100 }).notNull().unique(),
    name: varchar('name', { length: 255 }).notNull(),
    description: text('description'),
    strategy: varchar('strategy', { length: 50 }).notNull(),
    config: jsonb('config').$type<Record<string, unknown>>().notNull().default({}),
    isActive: boolean('is_active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    brandId: uuid('brand_id'),
    ...timestamps,
  },
  (table) => [index('idx_cx_smart_collections_active').on(table.isActive, table.sortOrder)],
);

export const cxEvents = pgTable(
  'cx_events',
  {
    id: id(),
    eventType: varchar('event_type', { length: 80 }).notNull(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    guestId: varchar('guest_id', { length: 255 }),
    sessionId: varchar('session_id', { length: 100 }),
    brandId: uuid('brand_id'),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
    processedAt: timestamp('processed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_cx_events_type_time').on(table.eventType, table.createdAt),
    index('idx_cx_events_user').on(table.userId, table.createdAt),
    index('idx_cx_events_unprocessed').on(table.processedAt),
  ],
);

export const cxRecommendationImpressions = pgTable(
  'cx_recommendation_impressions',
  {
    id: id(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    guestId: varchar('guest_id', { length: 255 }),
    block: varchar('block', { length: 80 }).notNull(),
    productId: uuid('product_id').references(() => products.id, { onDelete: 'set null' }),
    position: integer('position'),
    surface: varchar('surface', { length: 80 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_cx_rec_imp_block').on(table.block, table.createdAt),
    index('idx_cx_rec_imp_user').on(table.userId),
  ],
);

export const cxRecommendationClicks = pgTable(
  'cx_recommendation_clicks',
  {
    id: id(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    guestId: varchar('guest_id', { length: 255 }),
    block: varchar('block', { length: 80 }).notNull(),
    productId: uuid('product_id').references(() => products.id, { onDelete: 'set null' }),
    position: integer('position'),
    surface: varchar('surface', { length: 80 }),
    revenue: numeric('revenue', { precision: 12, scale: 2 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_cx_rec_click_block').on(table.block, table.createdAt),
    index('idx_cx_rec_click_user').on(table.userId),
  ],
);

export const cxRecommendationDaily = pgTable(
  'cx_recommendation_daily',
  {
    id: id(),
    date: date('date').notNull(),
    block: varchar('block', { length: 80 }).notNull(),
    impressions: integer('impressions').notNull().default(0),
    clicks: integer('clicks').notNull().default(0),
    conversions: integer('conversions').notNull().default(0),
    revenue: numeric('revenue', { precision: 12, scale: 2 }).notNull().default('0'),
    ...timestamps,
  },
  (table) => [uniqueIndex('uq_cx_rec_daily').on(table.date, table.block)],
);

export const cxGiftFinderSessions = pgTable(
  'cx_gift_finder_sessions',
  {
    id: id(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    guestId: varchar('guest_id', { length: 255 }),
    answers: jsonb('answers').$type<Record<string, unknown>>().notNull().default({}),
    resultCount: integer('result_count').notNull().default(0),
    correlationId: varchar('correlation_id', { length: 100 }),
    ...timestamps,
  },
  (table) => [index('idx_cx_gift_sessions_user').on(table.userId, table.createdAt)],
);

export const cxConsentAudit = pgTable(
  'cx_consent_audit',
  {
    id: id(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    guestId: varchar('guest_id', { length: 255 }),
    consentType: varchar('consent_type', { length: 50 }).notNull(),
    granted: boolean('granted').notNull(),
    source: varchar('source', { length: 50 }).notNull().default('preferences'),
    ...metadataColumn,
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_cx_consent_user').on(table.userId, table.createdAt)],
);
