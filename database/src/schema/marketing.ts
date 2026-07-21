import {
  pgTable,
  varchar,
  text,
  boolean,
  integer,
  numeric,
  uuid,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';
import { id, timestamps, softDelete, auditColumns, metadataColumn } from './_shared';
import { products, categories, brands, collections } from './catalog';
import { users } from './auth';

export const promotions = pgTable(
  'promotions',
  {
    id: id(),
    name: varchar('name', { length: 255 }).notNull(),
    slug: varchar('slug', { length: 255 }).notNull().unique(),
    description: text('description'),
    promotionType: varchar('promotion_type', { length: 30 }).notNull().default('limited_time'),
    discountType: varchar('discount_type', { length: 20 }).notNull(),
    discountValue: numeric('discount_value', { precision: 12, scale: 2 }).notNull(),
    minOrderAmount: numeric('min_order_amount', { precision: 12, scale: 2 }),
    maxDiscount: numeric('max_discount', { precision: 12, scale: 2 }),
    priority: integer('priority').notNull().default(100),
    bannerImageUrl: varchar('banner_image_url', { length: 500 }),
    startsAt: timestamp('starts_at', { withTimezone: true }),
    endsAt: timestamp('ends_at', { withTimezone: true }),
    isActive: boolean('is_active').notNull().default(true),
    ...metadataColumn,
    ...auditColumns,
    ...timestamps,
    ...softDelete,
  },
  (table) => [
    index('idx_promotions_active').on(table.isActive, table.startsAt),
    index('idx_promotions_type').on(table.promotionType, table.isActive),
  ],
);

export const promotionProducts = pgTable(
  'promotion_products',
  {
    id: id(),
    promotionId: uuid('promotion_id')
      .notNull()
      .references(() => promotions.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    discountOverride: numeric('discount_override', { precision: 12, scale: 2 }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_promotion_product').on(table.promotionId, table.productId),
    index('idx_promotion_products_promotion').on(table.promotionId),
  ],
);

export const giftCards = pgTable(
  'gift_cards',
  {
    id: id(),
    code: varchar('code', { length: 50 }).notNull().unique(),
    initialBalance: numeric('initial_balance', { precision: 12, scale: 2 }).notNull(),
    currentBalance: numeric('current_balance', { precision: 12, scale: 2 }).notNull(),
    currency: varchar('currency', { length: 3 }).notNull().default('INR'),
    purchasedByUserId: uuid('purchased_by_user_id').references(() => users.id),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    isActive: boolean('is_active').notNull().default(true),
    ...timestamps,
    ...softDelete,
  },
  (table) => [index('idx_gift_cards_code').on(table.code)],
);

export const giftCardTransactions = pgTable(
  'gift_card_transactions',
  {
    id: id(),
    giftCardId: uuid('gift_card_id')
      .notNull()
      .references(() => giftCards.id, { onDelete: 'cascade' }),
    orderId: uuid('order_id'),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    type: varchar('type', { length: 20 }).notNull(),
    ...timestamps,
  },
  (table) => [index('idx_gift_card_transactions_card').on(table.giftCardId)],
);

export const loyaltyPoints = pgTable(
  'loyalty_points',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: 'cascade' }),
    balance: integer('balance').notNull().default(0),
    lifetimeEarned: integer('lifetime_earned').notNull().default(0),
    tier: varchar('tier', { length: 30 }).notNull().default('bronze'),
    ...timestamps,
  },
  (table) => [index('idx_loyalty_points_user').on(table.userId)],
);

export const loyaltyTransactions = pgTable(
  'loyalty_transactions',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    points: integer('points').notNull(),
    type: varchar('type', { length: 30 }).notNull(),
    referenceType: varchar('reference_type', { length: 50 }),
    referenceId: uuid('reference_id'),
    description: text('description'),
    ...timestamps,
  },
  (table) => [index('idx_loyalty_transactions_user').on(table.userId, table.createdAt)],
);

export const referralCodes = pgTable(
  'referral_codes',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    code: varchar('code', { length: 50 }).notNull().unique(),
    usesCount: integer('uses_count').notNull().default(0),
    maxUses: integer('max_uses'),
    isActive: boolean('is_active').notNull().default(true),
    ...timestamps,
  },
  (table) => [index('idx_referral_codes_user').on(table.userId)],
);

export const promotionCategories = pgTable(
  'promotion_categories',
  {
    id: id(),
    promotionId: uuid('promotion_id')
      .notNull()
      .references(() => promotions.id, { onDelete: 'cascade' }),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'cascade' }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_promotion_category').on(table.promotionId, table.categoryId),
    index('idx_promotion_categories_promotion').on(table.promotionId),
  ],
);

export const promotionBrands = pgTable(
  'promotion_brands',
  {
    id: id(),
    promotionId: uuid('promotion_id')
      .notNull()
      .references(() => promotions.id, { onDelete: 'cascade' }),
    brandId: uuid('brand_id')
      .notNull()
      .references(() => brands.id, { onDelete: 'cascade' }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_promotion_brand').on(table.promotionId, table.brandId),
    index('idx_promotion_brands_promotion').on(table.promotionId),
  ],
);

export const promotionCollections = pgTable(
  'promotion_collections',
  {
    id: id(),
    promotionId: uuid('promotion_id')
      .notNull()
      .references(() => promotions.id, { onDelete: 'cascade' }),
    collectionId: uuid('collection_id')
      .notNull()
      .references(() => collections.id, { onDelete: 'cascade' }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_promotion_collection').on(table.promotionId, table.collectionId),
    index('idx_promotion_collections_promotion').on(table.promotionId),
  ],
);

// ─── Campaign Platform (Phase 13.3+) ────────────────────────────────────────

export const marketingCampaigns = pgTable(
  'marketing_campaigns',
  {
    id: id(),
    name: varchar('name', { length: 255 }).notNull(),
    slug: varchar('slug', { length: 255 }).notNull().unique(),
    description: text('description'),
    channel: varchar('channel', { length: 30 }).notNull(),
    status: varchar('status', { length: 20 }).notNull().default('draft'),
    segmentId: uuid('segment_id'),
    subject: varchar('subject', { length: 500 }),
    bodyTemplate: text('body_template'),
    scheduledAt: timestamp('scheduled_at', { withTimezone: true }),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    recipientCount: integer('recipient_count').notNull().default(0),
    ...metadataColumn,
    ...auditColumns,
    ...timestamps,
    ...softDelete,
  },
  (table) => [
    index('idx_marketing_campaigns_status').on(table.status, table.scheduledAt),
    index('idx_marketing_campaigns_channel').on(table.channel),
  ],
);

export const marketingCampaignSends = pgTable(
  'marketing_campaign_sends',
  {
    id: id(),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => marketingCampaigns.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    channel: varchar('channel', { length: 30 }).notNull(),
    status: varchar('status', { length: 20 }).notNull().default('pending'),
    openedAt: timestamp('opened_at', { withTimezone: true }),
    clickedAt: timestamp('clicked_at', { withTimezone: true }),
    convertedAt: timestamp('converted_at', { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index('idx_campaign_sends_campaign').on(table.campaignId),
    index('idx_campaign_sends_user').on(table.userId),
    index('idx_campaign_sends_status').on(table.status),
  ],
);

// ─── Segmentation (Phase 13.3+) ─────────────────────────────────────────────

export const marketingSegments = pgTable(
  'marketing_segments',
  {
    id: id(),
    name: varchar('name', { length: 255 }).notNull(),
    slug: varchar('slug', { length: 255 }).notNull().unique(),
    description: text('description'),
    segmentType: varchar('segment_type', { length: 30 }).notNull().default('dynamic'),
    memberCount: integer('member_count').notNull().default(0),
    lastComputedAt: timestamp('last_computed_at', { withTimezone: true }),
    isActive: boolean('is_active').notNull().default(true),
    ...metadataColumn,
    ...auditColumns,
    ...timestamps,
    ...softDelete,
  },
  (table) => [index('idx_marketing_segments_active').on(table.isActive)],
);

export const marketingSegmentRules = pgTable(
  'marketing_segment_rules',
  {
    id: id(),
    segmentId: uuid('segment_id')
      .notNull()
      .references(() => marketingSegments.id, { onDelete: 'cascade' }),
    field: varchar('field', { length: 100 }).notNull(),
    operator: varchar('operator', { length: 20 }).notNull(),
    value: jsonb('value').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    ...timestamps,
  },
  (table) => [index('idx_segment_rules_segment').on(table.segmentId)],
);

export const marketingSegmentMembers = pgTable(
  'marketing_segment_members',
  {
    id: id(),
    segmentId: uuid('segment_id')
      .notNull()
      .references(() => marketingSegments.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_segment_member').on(table.segmentId, table.userId),
    index('idx_segment_members_segment').on(table.segmentId),
    index('idx_segment_members_user').on(table.userId),
  ],
);

// ─── Automation Workflows (Phase 13.4+) ─────────────────────────────────────

export const marketingAutomationWorkflows = pgTable(
  'marketing_automation_workflows',
  {
    id: id(),
    name: varchar('name', { length: 255 }).notNull(),
    slug: varchar('slug', { length: 255 }).notNull().unique(),
    description: text('description'),
    triggerEvent: varchar('trigger_event', { length: 100 }).notNull(),
    triggerConfig: jsonb('trigger_config').notNull().default({}),
    status: varchar('status', { length: 20 }).notNull().default('draft'),
    isActive: boolean('is_active').notNull().default(false),
    ...metadataColumn,
    ...auditColumns,
    ...timestamps,
    ...softDelete,
  },
  (table) => [
    index('idx_automation_workflows_trigger').on(table.triggerEvent, table.isActive),
  ],
);

export const marketingAutomationSteps = pgTable(
  'marketing_automation_steps',
  {
    id: id(),
    workflowId: uuid('workflow_id')
      .notNull()
      .references(() => marketingAutomationWorkflows.id, { onDelete: 'cascade' }),
    stepType: varchar('step_type', { length: 30 }).notNull(),
    stepConfig: jsonb('step_config').notNull().default({}),
    sortOrder: integer('sort_order').notNull().default(0),
    delayMinutes: integer('delay_minutes').notNull().default(0),
    ...timestamps,
  },
  (table) => [index('idx_automation_steps_workflow').on(table.workflowId, table.sortOrder)],
);

export const marketingAutomationRuns = pgTable(
  'marketing_automation_runs',
  {
    id: id(),
    workflowId: uuid('workflow_id')
      .notNull()
      .references(() => marketingAutomationWorkflows.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => users.id),
    triggerEvent: varchar('trigger_event', { length: 100 }).notNull(),
    triggerPayload: jsonb('trigger_payload').notNull().default({}),
    status: varchar('status', { length: 20 }).notNull().default('running'),
    currentStepIndex: integer('current_step_index').notNull().default(0),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    lastError: text('last_error'),
    ...timestamps,
  },
  (table) => [
    index('idx_automation_runs_workflow').on(table.workflowId),
    index('idx_automation_runs_status').on(table.status),
    index('idx_automation_runs_user').on(table.userId),
  ],
);

// ─── Events & Analytics ─────────────────────────────────────────────────────

export const marketingEvents = pgTable(
  'marketing_events',
  {
    id: id(),
    eventType: varchar('event_type', { length: 100 }).notNull(),
    userId: uuid('user_id').references(() => users.id),
    payload: jsonb('payload').notNull().default({}),
    processedAt: timestamp('processed_at', { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index('idx_marketing_events_type').on(table.eventType, table.createdAt),
    index('idx_marketing_events_user').on(table.userId),
    index('idx_marketing_events_unprocessed').on(table.processedAt),
  ],
);

export const marketingAbTests = pgTable(
  'marketing_ab_tests',
  {
    id: id(),
    name: varchar('name', { length: 255 }).notNull(),
    slug: varchar('slug', { length: 255 }).notNull().unique(),
    testType: varchar('test_type', { length: 30 }).notNull(),
    status: varchar('status', { length: 20 }).notNull().default('draft'),
    trafficSplit: integer('traffic_split').notNull().default(50),
    winnerVariantId: uuid('winner_variant_id'),
    startsAt: timestamp('starts_at', { withTimezone: true }),
    endsAt: timestamp('ends_at', { withTimezone: true }),
    ...metadataColumn,
    ...auditColumns,
    ...timestamps,
    ...softDelete,
  },
  (table) => [index('idx_ab_tests_status').on(table.status)],
);

export const marketingAbTestVariants = pgTable(
  'marketing_ab_test_variants',
  {
    id: id(),
    testId: uuid('test_id')
      .notNull()
      .references(() => marketingAbTests.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 100 }).notNull(),
    variantConfig: jsonb('variant_config').notNull().default({}),
    impressions: integer('impressions').notNull().default(0),
    conversions: integer('conversions').notNull().default(0),
    ...timestamps,
  },
  (table) => [index('idx_ab_test_variants_test').on(table.testId)],
);

export const marketingAnalyticsDaily = pgTable(
  'marketing_analytics_daily',
  {
    id: id(),
    date: timestamp('date', { withTimezone: true }).notNull(),
    metricType: varchar('metric_type', { length: 50 }).notNull(),
    entityType: varchar('entity_type', { length: 50 }),
    entityId: uuid('entity_id'),
    value: numeric('value', { precision: 14, scale: 2 }).notNull().default('0'),
    count: integer('count').notNull().default(0),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_marketing_analytics_daily').on(
      table.date,
      table.metricType,
      table.entityType,
      table.entityId,
    ),
    index('idx_marketing_analytics_metric').on(table.metricType, table.date),
  ],
);
