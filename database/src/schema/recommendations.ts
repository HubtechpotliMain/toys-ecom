import { pgTable, uuid, integer, date, numeric, index, uniqueIndex } from 'drizzle-orm/pg-core';
import { id, timestamps } from './_shared';
import { products } from './catalog';

export const productCoPurchases = pgTable(
  'product_co_purchases',
  {
    id: id(),
    productA: uuid('product_a')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    productB: uuid('product_b')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    pairCount: integer('pair_count').notNull().default(0),
    updatedAt: timestamps.updatedAt,
  },
  (table) => [
    uniqueIndex('uq_product_co_purchases_pair').on(table.productA, table.productB),
    index('idx_product_co_purchases_a').on(table.productA, table.pairCount),
  ],
);

export const productSalesDaily = pgTable(
  'product_sales_daily',
  {
    id: id(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    date: date('date').notNull(),
    units: integer('units').notNull().default(0),
    revenue: numeric('revenue', { precision: 12, scale: 2 }).notNull().default('0'),
    views: integer('views').notNull().default(0),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_product_sales_daily').on(table.productId, table.date),
    index('idx_product_sales_daily_date').on(table.date, table.units),
  ],
);
