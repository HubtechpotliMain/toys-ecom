import {
  pgTable,
  varchar,
  text,
  uuid,
  jsonb,
  timestamp,
  index,
  integer,
  numeric,
  boolean,
} from 'drizzle-orm/pg-core';
import { id, timestamps } from './_shared';
import { orders } from './commerce';
import { productVariants } from './catalog';
import { warehouses } from './inventory';

export const shiprocketOrders = pgTable(
  'shiprocket_orders',
  {
    id: id(),
    orderId: uuid('order_id')
      .notNull()
      .unique()
      .references(() => orders.id),
    warehouseId: uuid('warehouse_id').references(() => warehouses.id),
    shiprocketOrderId: varchar('shiprocket_order_id', { length: 100 }),
    shiprocketShipmentId: varchar('shiprocket_shipment_id', { length: 100 }),
    awbCode: varchar('awb_code', { length: 50 }),
    courierId: varchar('courier_id', { length: 50 }),
    courierName: varchar('courier_name', { length: 100 }),
    status: varchar('status', { length: 50 }).notNull().default('pending'),
    labelUrl: text('label_url'),
    manifestUrl: text('manifest_url'),
    invoiceUrl: text('invoice_url'),
    trackingUrl: text('tracking_url'),
    packageWeightKg: numeric('package_weight_kg', { precision: 8, scale: 3 }),
    lengthCm: numeric('length_cm', { precision: 8, scale: 2 }),
    breadthCm: numeric('breadth_cm', { precision: 8, scale: 2 }),
    heightCm: numeric('height_cm', { precision: 8, scale: 2 }),
    pickupScheduledAt: timestamp('pickup_scheduled_at', { withTimezone: true }),
    shippedAt: timestamp('shipped_at', { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index('idx_shiprocket_orders_order').on(table.orderId),
    index('idx_shiprocket_orders_awb').on(table.awbCode),
    index('idx_shiprocket_orders_status').on(table.status),
  ],
);

export const packingJobs = pgTable(
  'packing_jobs',
  {
    id: id(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    warehouseId: uuid('warehouse_id').references(() => warehouses.id),
    status: varchar('status', { length: 30 }).notNull().default('queued'),
    packedBy: uuid('packed_by'),
    startedAt: timestamp('started_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    packageWeightKg: numeric('package_weight_kg', { precision: 8, scale: 3 }),
    lengthCm: numeric('length_cm', { precision: 8, scale: 2 }),
    breadthCm: numeric('breadth_cm', { precision: 8, scale: 2 }),
    heightCm: numeric('height_cm', { precision: 8, scale: 2 }),
    qualityChecked: boolean('quality_checked').notNull().default(false),
    notes: text('notes'),
    ...timestamps,
  },
  (table) => [
    index('idx_packing_jobs_order').on(table.orderId),
    index('idx_packing_jobs_status').on(table.status),
    index('idx_packing_jobs_warehouse').on(table.warehouseId),
  ],
);

export const packingJobItems = pgTable(
  'packing_job_items',
  {
    id: id(),
    packingJobId: uuid('packing_job_id')
      .notNull()
      .references(() => packingJobs.id, { onDelete: 'cascade' }),
    orderItemId: uuid('order_item_id').notNull(),
    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id),
    quantityExpected: integer('quantity_expected').notNull(),
    quantityPacked: integer('quantity_packed').notNull().default(0),
    checked: boolean('checked').notNull().default(false),
    ...timestamps,
  },
  (table) => [index('idx_packing_job_items_job').on(table.packingJobId)],
);

export const shiprocketTracking = pgTable(
  'shiprocket_tracking',
  {
    id: id(),
    shiprocketOrderId: uuid('shiprocket_order_id')
      .notNull()
      .references(() => shiprocketOrders.id, { onDelete: 'cascade' }),
    status: varchar('status', { length: 100 }).notNull(),
    location: varchar('location', { length: 255 }),
    activity: text('activity'),
    timestamp: timestamp('timestamp', { withTimezone: true }).notNull(),
    rawPayload: jsonb('raw_payload'),
    ...timestamps,
  },
  (table) => [index('idx_shiprocket_tracking_order').on(table.shiprocketOrderId)],
);

export const trackingEvents = pgTable(
  'tracking_events',
  {
    id: id(),
    shiprocketOrderId: uuid('shiprocket_order_id')
      .notNull()
      .references(() => shiprocketOrders.id, { onDelete: 'cascade' }),
    status: varchar('status', { length: 100 }).notNull(),
    location: varchar('location', { length: 255 }),
    description: text('description'),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull(),
    rawPayload: jsonb('raw_payload'),
    ...timestamps,
  },
  (table) => [
    index('idx_tracking_events_shiprocket').on(table.shiprocketOrderId, table.occurredAt),
  ],
);

export const shiprocketWebhookEvents = pgTable(
  'shiprocket_webhook_events',
  {
    id: id(),
    /** SHA-256 hash of the normalized payload used for deduplication. */
    payloadHash: varchar('payload_hash', { length: 64 }).notNull().unique(),
    /** AWB or shipment_id extracted from the payload — for fast lookup. */
    awbCode: varchar('awb_code', { length: 50 }),
    eventType: varchar('event_type', { length: 100 }),
    processed: boolean('processed').notNull().default(false),
    processedAt: timestamp('processed_at', { withTimezone: true }),
    rawPayload: jsonb('raw_payload').notNull(),
    ...timestamps,
  },
  (table) => [
    index('idx_sr_webhook_events_awb').on(table.awbCode),
    index('idx_sr_webhook_events_created').on(table.createdAt),
  ],
);
