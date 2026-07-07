import {
  pgTable,
  varchar,
  text,
  boolean,
  integer,
  uuid,
  jsonb,
  timestamp,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';
import { id, timestamps, softDelete, versionColumn } from './_shared';
import { productVariants } from './catalog';

export const warehouses = pgTable(
  'warehouses',
  {
    id: id(),
    name: varchar('name', { length: 100 }).notNull(),
    code: varchar('code', { length: 20 }).notNull().unique(),
    address: jsonb('address').notNull().default({}),
    isDefault: boolean('is_default').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    ...timestamps,
    ...softDelete,
  },
  (table) => [index('idx_warehouses_default').on(table.isDefault)],
);

export const inventory = pgTable(
  'inventory',
  {
    id: id(),
    variantId: uuid('variant_id')
      .notNull()
      .unique()
      .references(() => productVariants.id, { onDelete: 'cascade' }),
    warehouseId: uuid('warehouse_id').references(() => warehouses.id),
    quantity: integer('quantity').notNull().default(0),
    reservedQuantity: integer('reserved_quantity').notNull().default(0),
    lowStockThreshold: integer('low_stock_threshold').notNull().default(5),
    ...versionColumn,
    updatedAt: timestamps.updatedAt,
  },
  (table) => [
    index('idx_inventory_variant').on(table.variantId),
    index('idx_inventory_warehouse').on(table.warehouseId),
  ],
);

export const inventoryLocations = pgTable(
  'inventory_locations',
  {
    id: id(),
    warehouseId: uuid('warehouse_id')
      .notNull()
      .references(() => warehouses.id, { onDelete: 'cascade' }),
    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id, { onDelete: 'cascade' }),
    quantity: integer('quantity').notNull().default(0),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_inventory_location').on(table.warehouseId, table.variantId),
    index('idx_inventory_locations_warehouse').on(table.warehouseId),
  ],
);

export const stockHistory = pgTable(
  'stock_history',
  {
    id: id(),
    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id),
    warehouseId: uuid('warehouse_id').references(() => warehouses.id),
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

export const reservedStock = pgTable(
  'reserved_stock',
  {
    id: id(),
    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id, { onDelete: 'cascade' }),
    orderId: uuid('order_id'),
    cartId: uuid('cart_id'),
    quantity: integer('quantity').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    ...timestamps,
  },
  (table) => [
    index('idx_reserved_stock_variant').on(table.variantId),
    index('idx_reserved_stock_expires').on(table.expiresAt),
  ],
);

export const lowStockAlerts = pgTable(
  'low_stock_alerts',
  {
    id: id(),
    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id, { onDelete: 'cascade' }),
    warehouseId: uuid('warehouse_id').references(() => warehouses.id),
    quantityAtAlert: integer('quantity_at_alert').notNull(),
    threshold: integer('threshold').notNull(),
    acknowledgedAt: timestamp('acknowledged_at', { withTimezone: true }),
    ...timestamps,
  },
  (table) => [index('idx_low_stock_alerts_variant').on(table.variantId)],
);

export const purchaseEntries = pgTable(
  'purchase_entries',
  {
    id: id(),
    warehouseId: uuid('warehouse_id')
      .notNull()
      .references(() => warehouses.id),
    supplierName: varchar('supplier_name', { length: 255 }),
    referenceNumber: varchar('reference_number', { length: 100 }),
    status: varchar('status', { length: 30 }).notNull().default('received'),
    notes: text('notes'),
    receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
    createdBy: uuid('created_by'),
    ...timestamps,
  },
  (table) => [index('idx_purchase_entries_warehouse').on(table.warehouseId)],
);

export const purchaseEntryItems = pgTable(
  'purchase_entry_items',
  {
    id: id(),
    purchaseEntryId: uuid('purchase_entry_id')
      .notNull()
      .references(() => purchaseEntries.id, { onDelete: 'cascade' }),
    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id),
    quantity: integer('quantity').notNull(),
    unitCost: varchar('unit_cost', { length: 20 }),
    ...timestamps,
  },
  (table) => [index('idx_purchase_entry_items_entry').on(table.purchaseEntryId)],
);
