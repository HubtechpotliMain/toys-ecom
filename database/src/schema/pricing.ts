import { pgTable, varchar, text, integer, uuid, numeric, timestamp, index } from 'drizzle-orm/pg-core';
import { id, timestamps, softDelete, auditColumns } from './_shared';
import { productVariants } from './catalog';

export const scheduledVariantPrices = pgTable(
  'scheduled_variant_prices',
  {
    id: id(),
    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 120 }),
    price: numeric('price', { precision: 12, scale: 2 }).notNull(),
    compareAtPrice: numeric('compare_at_price', { precision: 12, scale: 2 }),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }),
    priority: integer('priority').notNull().default(100),
    ...auditColumns,
    ...timestamps,
    ...softDelete,
  },
  (table) => [
    index('idx_scheduled_variant_prices_variant').on(table.variantId, table.startsAt),
    index('idx_scheduled_variant_prices_active').on(table.startsAt, table.endsAt),
  ],
);

export const pricingHistory = pgTable(
  'pricing_history',
  {
    id: id(),
    entityType: varchar('entity_type', { length: 40 }).notNull(),
    entityId: uuid('entity_id').notNull(),
    field: varchar('field', { length: 60 }).notNull(),
    oldValue: text('old_value'),
    newValue: text('new_value'),
    reason: varchar('reason', { length: 120 }),
    changedBy: uuid('changed_by'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_pricing_history_entity').on(table.entityType, table.entityId, table.createdAt)],
);

