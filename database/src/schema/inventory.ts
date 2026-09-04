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
  check,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { id, timestamps, softDelete, versionColumn } from './_shared';
import { productVariants } from './catalog';

export const warehouses = pgTable(
  'warehouses',
  {
    id: id(),
    name: varchar('name', { length: 100 }).notNull(),
    code: varchar('code', { length: 20 }).notNull().unique(),
    address: jsonb('address').notNull().default({}),
    country: varchar('country', { length: 2 }),
    state: varchar('state', { length: 100 }),
    city: varchar('city', { length: 100 }),
    pincode: varchar('pincode', { length: 10 }),
    manager: varchar('manager', { length: 100 }),
    phone: varchar('phone', { length: 20 }),
    email: varchar('email', { length: 255 }),
    workingHours: jsonb('working_hours').notNull().default({}),
    warehouseType: varchar('warehouse_type', { length: 30 }).notNull().default('fulfillment'),
    status: varchar('status', { length: 20 }).notNull().default('active'),
    priority: integer('priority').notNull().default(0),
    isDefault: boolean('is_default').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    ...timestamps,
    ...softDelete,
  },
  (table) => [
    index('idx_warehouses_default').on(table.isDefault),
    index('idx_warehouses_type').on(table.warehouseType),
    index('idx_warehouses_status').on(table.status),
  ],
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
    check('chk_inventory_quantity_non_negative', sql`${table.quantity} >= 0`),
    check('chk_inventory_reserved_non_negative', sql`${table.reservedQuantity} >= 0`),
    check('chk_inventory_reserved_lte_quantity', sql`${table.reservedQuantity} <= ${table.quantity}`),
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
    locationId: uuid('location_id'),
    quantity: integer('quantity').notNull().default(0),
    reservedQuantity: integer('reserved_quantity').notNull().default(0),
    incomingQuantity: integer('incoming_quantity').notNull().default(0),
    damagedQuantity: integer('damaged_quantity').notNull().default(0),
    returnedQuantity: integer('returned_quantity').notNull().default(0),
    blockedQuantity: integer('blocked_quantity').notNull().default(0),
    transitQuantity: integer('transit_quantity').notNull().default(0),
    minStock: integer('min_stock').notNull().default(0),
    maxStock: integer('max_stock'),
    reorderPoint: integer('reorder_point'),
    safetyStock: integer('safety_stock'),
    ...versionColumn,
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_inventory_location').on(table.warehouseId, table.variantId),
    index('idx_inventory_locations_warehouse').on(table.warehouseId),
    index('idx_inventory_locations_variant').on(table.variantId),
    index('idx_inventory_locations_location').on(table.locationId),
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
    stockBucket: varchar('stock_bucket', { length: 30 }).notNull().default('available'),
    quantityChange: integer('quantity_change').notNull(),
    quantityBefore: integer('quantity_before').notNull(),
    quantityAfter: integer('quantity_after').notNull(),
    referenceType: varchar('reference_type', { length: 50 }),
    referenceId: uuid('reference_id'),
    reason: varchar('reason', { length: 100 }),
    notes: text('notes'),
    oldValues: jsonb('old_values'),
    newValues: jsonb('new_values'),
    ipAddress: varchar('ip_address', { length: 45 }),
    userAgent: text('user_agent'),
    createdBy: uuid('created_by'),
    ...timestamps,
  },
  (table) => [
    index('idx_stock_history_variant').on(table.variantId),
    index('idx_stock_history_warehouse').on(table.warehouseId),
    index('idx_stock_history_created').on(table.createdAt),
    index('idx_stock_history_type').on(table.changeType),
  ],
);

export const reservedStock = pgTable(
  'reserved_stock',
  {
    id: id(),
    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id, { onDelete: 'cascade' }),
    warehouseId: uuid('warehouse_id').references(() => warehouses.id),
    orderId: uuid('order_id'),
    cartId: uuid('cart_id'),
    quantity: integer('quantity').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    ...timestamps,
  },
  (table) => [
    index('idx_reserved_stock_variant').on(table.variantId),
    index('idx_reserved_stock_expires').on(table.expiresAt),
    index('idx_reserved_stock_order').on(table.orderId),
    index('idx_reserved_stock_warehouse').on(table.warehouseId),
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
    supplierId: uuid('supplier_id'),
    supplierName: varchar('supplier_name', { length: 255 }),
    referenceNumber: varchar('reference_number', { length: 100 }),
    status: varchar('status', { length: 30 }).notNull().default('pending'),
    expectedDeliveryAt: timestamp('expected_delivery_at', { withTimezone: true }),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    approvedBy: uuid('approved_by'),
    notes: text('notes'),
    receivedAt: timestamp('received_at', { withTimezone: true }),
    createdBy: uuid('created_by'),
    ...timestamps,
  },
  (table) => [
    index('idx_purchase_entries_warehouse').on(table.warehouseId),
    index('idx_purchase_entries_supplier').on(table.supplierId),
    index('idx_purchase_entries_status').on(table.status),
  ],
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
