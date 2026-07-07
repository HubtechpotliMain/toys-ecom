import {
  pgTable,
  varchar,
  text,
  uuid,
  jsonb,
  timestamp,
  index,
} from 'drizzle-orm/pg-core';
import { id, timestamps } from './_shared';
import { orders } from './commerce';

export const shiprocketOrders = pgTable(
  'shiprocket_orders',
  {
    id: id(),
    orderId: uuid('order_id')
      .notNull()
      .unique()
      .references(() => orders.id),
    shiprocketOrderId: varchar('shiprocket_order_id', { length: 100 }),
    shiprocketShipmentId: varchar('shiprocket_shipment_id', { length: 100 }),
    awbCode: varchar('awb_code', { length: 50 }),
    courierName: varchar('courier_name', { length: 100 }),
    status: varchar('status', { length: 50 }).notNull().default('pending'),
    labelUrl: text('label_url'),
    pickupScheduledAt: timestamp('pickup_scheduled_at', { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index('idx_shiprocket_orders_order').on(table.orderId),
    index('idx_shiprocket_orders_awb').on(table.awbCode),
  ],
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
