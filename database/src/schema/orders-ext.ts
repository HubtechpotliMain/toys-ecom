import {
  pgTable,
  varchar,
  text,
  integer,
  numeric,
  uuid,
  jsonb,
  timestamp,
  index,
} from 'drizzle-orm/pg-core';
import { id, timestamps, metadataColumn } from './_shared';
import { users } from './auth';
import { orders } from './commerce';
import { productVariants } from './catalog';
import { transactions } from './payments';

export const orderStatusHistory = pgTable(
  'order_status_history',
  {
    id: id(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    fromStatus: varchar('from_status', { length: 30 }),
    toStatus: varchar('to_status', { length: 30 }).notNull(),
    notes: text('notes'),
    createdBy: uuid('created_by'),
    createdAt: timestamps.createdAt,
  },
  (table) => [index('idx_order_status_history_order').on(table.orderId, table.createdAt)],
);

export const refunds = pgTable(
  'refunds',
  {
    id: id(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id),
    paymentId: uuid('payment_id').references(() => transactions.id),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    reason: text('reason'),
    status: varchar('status', { length: 20 }).notNull().default('pending'),
    providerRefundId: varchar('provider_refund_id', { length: 100 }),
    processedAt: timestamp('processed_at', { withTimezone: true }),
    createdBy: uuid('created_by'),
    ...timestamps,
  },
  (table) => [
    index('idx_refunds_order').on(table.orderId),
    index('idx_refunds_status').on(table.status),
  ],
);

export const returns = pgTable(
  'returns',
  {
    id: id(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id),
    userId: uuid('user_id').references(() => users.id),
    status: varchar('status', { length: 30 }).notNull().default('requested'),
    reason: text('reason').notNull(),
    notes: text('notes'),
    ...metadataColumn,
    ...timestamps,
  },
  (table) => [index('idx_returns_order').on(table.orderId)],
);

export const returnItems = pgTable(
  'return_items',
  {
    id: id(),
    returnId: uuid('return_id')
      .notNull()
      .references(() => returns.id, { onDelete: 'cascade' }),
    orderItemId: uuid('order_item_id').notNull(),
    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id),
    quantity: integer('quantity').notNull(),
    reason: text('reason'),
    ...timestamps,
  },
  (table) => [index('idx_return_items_return').on(table.returnId)],
);

export const exchanges = pgTable(
  'exchanges',
  {
    id: id(),
    returnId: uuid('return_id')
      .notNull()
      .references(() => returns.id, { onDelete: 'cascade' }),
    originalVariantId: uuid('original_variant_id')
      .notNull()
      .references(() => productVariants.id),
    replacementVariantId: uuid('replacement_variant_id')
      .notNull()
      .references(() => productVariants.id),
    status: varchar('status', { length: 30 }).notNull().default('pending'),
    ...timestamps,
  },
  (table) => [index('idx_exchanges_return').on(table.returnId)],
);
