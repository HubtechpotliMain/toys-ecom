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
  numeric,
} from 'drizzle-orm/pg-core';
import { id, timestamps, softDelete, versionColumn } from './_shared';
import { warehouses } from './inventory';
import { productVariants } from './catalog';

export const warehouseLocations = pgTable(
  'warehouse_locations',
  {
    id: id(),
    warehouseId: uuid('warehouse_id')
      .notNull()
      .references(() => warehouses.id, { onDelete: 'cascade' }),
    zone: varchar('zone', { length: 50 }),
    rack: varchar('rack', { length: 50 }),
    shelf: varchar('shelf', { length: 50 }),
    bin: varchar('bin', { length: 50 }),
    locationCode: varchar('location_code', { length: 50 }).notNull(),
    isActive: boolean('is_active').notNull().default(true),
    ...timestamps,
    ...softDelete,
  },
  (table) => [
    uniqueIndex('uq_warehouse_location_code').on(table.warehouseId, table.locationCode),
    index('idx_warehouse_locations_warehouse').on(table.warehouseId),
  ],
);

export const suppliers = pgTable(
  'suppliers',
  {
    id: id(),
    name: varchar('name', { length: 255 }).notNull(),
    code: varchar('code', { length: 50 }).notNull().unique(),
    contactName: varchar('contact_name', { length: 100 }),
    email: varchar('email', { length: 255 }),
    phone: varchar('phone', { length: 20 }),
    gstNumber: varchar('gst_number', { length: 20 }),
    address: jsonb('address').notNull().default({}),
    leadTimeDays: integer('lead_time_days').notNull().default(7),
    paymentTerms: varchar('payment_terms', { length: 100 }),
    rating: numeric('rating', { precision: 3, scale: 2 }),
    isActive: boolean('is_active').notNull().default(true),
    notes: text('notes'),
    ...timestamps,
    ...softDelete,
  },
  (table) => [
    index('idx_suppliers_name').on(table.name),
    index('idx_suppliers_active').on(table.isActive),
  ],
);

export const supplierProducts = pgTable(
  'supplier_products',
  {
    id: id(),
    supplierId: uuid('supplier_id')
      .notNull()
      .references(() => suppliers.id, { onDelete: 'cascade' }),
    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id, { onDelete: 'cascade' }),
    supplierSku: varchar('supplier_sku', { length: 100 }),
    unitCost: numeric('unit_cost', { precision: 12, scale: 2 }),
    leadTimeDays: integer('lead_time_days'),
    minOrderQty: integer('min_order_qty'),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_supplier_variant').on(table.supplierId, table.variantId),
    index('idx_supplier_products_supplier').on(table.supplierId),
  ],
);

export const stockTransfers = pgTable(
  'stock_transfers',
  {
    id: id(),
    transferNumber: varchar('transfer_number', { length: 50 }).notNull().unique(),
    fromWarehouseId: uuid('from_warehouse_id')
      .notNull()
      .references(() => warehouses.id),
    toWarehouseId: uuid('to_warehouse_id')
      .notNull()
      .references(() => warehouses.id),
    status: varchar('status', { length: 30 }).notNull().default('requested'),
    requestedBy: uuid('requested_by'),
    approvedBy: uuid('approved_by'),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    shippedAt: timestamp('shipped_at', { withTimezone: true }),
    receivedAt: timestamp('received_at', { withTimezone: true }),
    notes: text('notes'),
    ...timestamps,
  },
  (table) => [
    index('idx_stock_transfers_from').on(table.fromWarehouseId),
    index('idx_stock_transfers_to').on(table.toWarehouseId),
    index('idx_stock_transfers_status').on(table.status),
  ],
);

export const stockTransferItems = pgTable(
  'stock_transfer_items',
  {
    id: id(),
    transferId: uuid('transfer_id')
      .notNull()
      .references(() => stockTransfers.id, { onDelete: 'cascade' }),
    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id),
    quantityRequested: integer('quantity_requested').notNull(),
    quantityShipped: integer('quantity_shipped'),
    quantityReceived: integer('quantity_received'),
    ...timestamps,
  },
  (table) => [index('idx_stock_transfer_items_transfer').on(table.transferId)],
);

export const stockAdjustments = pgTable(
  'stock_adjustments',
  {
    id: id(),
    adjustmentNumber: varchar('adjustment_number', { length: 50 }).notNull().unique(),
    warehouseId: uuid('warehouse_id')
      .notNull()
      .references(() => warehouses.id),
    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id),
    stockBucket: varchar('stock_bucket', { length: 30 }).notNull().default('available'),
    quantityChange: integer('quantity_change').notNull(),
    reason: varchar('reason', { length: 50 }).notNull(),
    notes: text('notes'),
    status: varchar('status', { length: 20 }).notNull().default('completed'),
    createdBy: uuid('created_by'),
    approvedBy: uuid('approved_by'),
    ...timestamps,
  },
  (table) => [
    index('idx_stock_adjustments_warehouse').on(table.warehouseId),
    index('idx_stock_adjustments_variant').on(table.variantId),
    index('idx_stock_adjustments_reason').on(table.reason),
  ],
);

export const stockBatches = pgTable(
  'stock_batches',
  {
    id: id(),
    warehouseId: uuid('warehouse_id')
      .notNull()
      .references(() => warehouses.id, { onDelete: 'cascade' }),
    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id, { onDelete: 'cascade' }),
    batchNumber: varchar('batch_number', { length: 100 }).notNull(),
    lotNumber: varchar('lot_number', { length: 100 }),
    quantity: integer('quantity').notNull().default(0),
    manufacturingDate: timestamp('manufacturing_date', { withTimezone: true }),
    expiryDate: timestamp('expiry_date', { withTimezone: true }),
    locationId: uuid('location_id').references(() => warehouseLocations.id),
    ...timestamps,
  },
  (table) => [
    index('idx_stock_batches_warehouse_variant').on(table.warehouseId, table.variantId),
    index('idx_stock_batches_expiry').on(table.expiryDate),
    index('idx_stock_batches_batch').on(table.batchNumber),
  ],
);

export const productBarcodes = pgTable(
  'product_barcodes',
  {
    id: id(),
    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id, { onDelete: 'cascade' }),
    barcode: varchar('barcode', { length: 100 }).notNull(),
    barcodeType: varchar('barcode_type', { length: 20 }).notNull().default('custom'),
    isPrimary: boolean('is_primary').notNull().default(false),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_product_barcode').on(table.barcode),
    index('idx_product_barcodes_variant').on(table.variantId),
  ],
);

export const productBundles = pgTable(
  'product_bundles',
  {
    id: id(),
    bundleVariantId: uuid('bundle_variant_id')
      .notNull()
      .unique()
      .references(() => productVariants.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 255 }).notNull(),
    isActive: boolean('is_active').notNull().default(true),
    ...timestamps,
  },
  (table) => [index('idx_product_bundles_variant').on(table.bundleVariantId)],
);

export const productBundleItems = pgTable(
  'product_bundle_items',
  {
    id: id(),
    bundleId: uuid('bundle_id')
      .notNull()
      .references(() => productBundles.id, { onDelete: 'cascade' }),
    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id),
    quantity: integer('quantity').notNull().default(1),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_bundle_item').on(table.bundleId, table.variantId),
    index('idx_product_bundle_items_bundle').on(table.bundleId),
  ],
);

export const productKits = pgTable(
  'product_kits',
  {
    id: id(),
    kitVariantId: uuid('kit_variant_id')
      .notNull()
      .unique()
      .references(() => productVariants.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 255 }).notNull(),
    isActive: boolean('is_active').notNull().default(true),
    ...timestamps,
  },
  (table) => [index('idx_product_kits_variant').on(table.kitVariantId)],
);

export const productKitItems = pgTable(
  'product_kit_items',
  {
    id: id(),
    kitId: uuid('kit_id')
      .notNull()
      .references(() => productKits.id, { onDelete: 'cascade' }),
    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id),
    quantity: integer('quantity').notNull().default(1),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_kit_item').on(table.kitId, table.variantId),
    index('idx_product_kit_items_kit').on(table.kitId),
  ],
);

export const inventoryImportJobs = pgTable(
  'inventory_import_jobs',
  {
    id: id(),
    fileName: varchar('file_name', { length: 255 }).notNull(),
    status: varchar('status', { length: 30 }).notNull().default('pending'),
    totalRows: integer('total_rows').notNull().default(0),
    processedRows: integer('processed_rows').notNull().default(0),
    errorRows: integer('error_rows').notNull().default(0),
    previewData: jsonb('preview_data'),
    errorLog: jsonb('error_log'),
    rollbackData: jsonb('rollback_data'),
    createdBy: uuid('created_by'),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    ...timestamps,
  },
  (table) => [index('idx_inventory_import_jobs_status').on(table.status)],
);
