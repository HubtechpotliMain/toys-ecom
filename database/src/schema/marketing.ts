import {
  pgTable,
  varchar,
  text,
  boolean,
  integer,
  numeric,
  uuid,
  timestamp,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';
import { id, timestamps, softDelete, auditColumns } from './_shared';
import { products } from './catalog';
import { users } from './auth';

export const promotions = pgTable(
  'promotions',
  {
    id: id(),
    name: varchar('name', { length: 255 }).notNull(),
    slug: varchar('slug', { length: 255 }).notNull().unique(),
    description: text('description'),
    discountType: varchar('discount_type', { length: 20 }).notNull(),
    discountValue: numeric('discount_value', { precision: 12, scale: 2 }).notNull(),
    startsAt: timestamp('starts_at', { withTimezone: true }),
    endsAt: timestamp('ends_at', { withTimezone: true }),
    isActive: boolean('is_active').notNull().default(true),
    ...auditColumns,
    ...timestamps,
    ...softDelete,
  },
  (table) => [index('idx_promotions_active').on(table.isActive, table.startsAt)],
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
