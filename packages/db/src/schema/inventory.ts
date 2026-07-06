import {
  pgTable,
  integer,
  uuid,
  varchar,
  text,
  index,
} from 'drizzle-orm/pg-core';
import { id, timestamps } from './_shared';
import { productVariants } from './catalog';

export const inventory = pgTable(
  'inventory',
  {
    id: id(),
    variantId: uuid('variant_id')
      .notNull()
      .unique()
      .references(() => productVariants.id, { onDelete: 'cascade' }),
    quantity: integer('quantity').notNull().default(0),
    reservedQuantity: integer('reserved_quantity').notNull().default(0),
    lowStockThreshold: integer('low_stock_threshold').notNull().default(5),
    version: integer('version').notNull().default(1),
    updatedAt: timestamps.updatedAt,
  },
  (table) => [index('idx_inventory_variant').on(table.variantId)],
);

export const stockHistory = pgTable(
  'stock_history',
  {
    id: id(),
    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id),
    changeType: varchar('change_type', { length: 30 }).notNull(),
    quantityChange: integer('quantity_change').notNull(),
    quantityBefore: integer('quantity_before').notNull(),
    quantityAfter: integer('quantity_after').notNull(),
    referenceType: varchar('reference_type', { length: 50 }),
    referenceId: uuid('reference_id'),
    notes: text('notes'),
    createdBy: uuid('created_by'),
    ...timestamps,
  },
  (table) => [
    index('idx_stock_history_variant').on(table.variantId),
    index('idx_stock_history_created').on(table.createdAt),
  ],
);
