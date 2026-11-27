import { pgTable, varchar, text, uuid, jsonb, timestamp, date, index, integer, uniqueIndex } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { id, timestamps } from './_shared';
import { orders } from './commerce';
import { courierShipments, courierTrackingEvents } from './courier';

// ─── Manual courier shipments (migration 0099) ───────────────────────────────
//
// A manual shipment is a courier_shipments row with provider = 'manual': staff
// booked it by hand on the partner's seller panel and record every status.
// Strictly additive, like 0093: new tables and indexes only, no new columns on
// existing tables, so an API instance that predates this migration keeps
// working on the new schema during a rolling deploy.

/** What a manual booking carries beyond courier_shipments. One row per manual shipment. */
export const manualShipmentDetails = pgTable(
  'manual_shipment_details',
  {
    shipmentId: uuid('shipment_id')
      .primaryKey()
      .references(() => courierShipments.id, { onDelete: 'cascade' }),
    /** Partner key from the admin-editable registry (courier_provider_settings 'manual'). */
    partnerKey: varchar('partner_key', { length: 40 }).notNull(),
    /** Customer-facing tracking link; https only (CHECK). Null = none known. */
    trackingUrl: varchar('tracking_url', { length: 500 }),
    bookedAt: timestamp('booked_at', { withTimezone: true }).notNull(),
    expectedPickupOn: date('expected_pickup_on'),
    expectedDeliveryOn: date('expected_delivery_on'),
    partnerReference: varchar('partner_reference', { length: 120 }),
    /** Staff only. Never sent to a customer. */
    internalNote: text('internal_note'),
    createdBy: uuid('created_by'),
    updatedBy: uuid('updated_by'),
    ...timestamps,
  },
  (t) => [index('idx_manual_shipment_details_partner').on(t.partnerKey)],
);

/**
 * A human stop on an order ("payment issue", "address issue", …) that the
 * system cannot detect. It changes neither status nor payment_status; it only
 * blocks pre-dispatch actions until released with a note.
 */
export const orderHolds = pgTable(
  'order_holds',
  {
    id: id(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    reasonCode: varchar('reason_code', { length: 40 }).notNull(),
    customerMessage: varchar('customer_message', { length: 300 }),
    internalNote: text('internal_note'),
    placedBy: uuid('placed_by'),
    placedAt: timestamp('placed_at', { withTimezone: true }).notNull().defaultNow(),
    releasedBy: uuid('released_by'),
    releasedAt: timestamp('released_at', { withTimezone: true }),
    releaseNote: text('release_note'),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('uq_order_holds_active').on(t.orderId).where(sql`released_at IS NULL`),
    index('idx_order_holds_order').on(t.orderId, t.placedAt),
  ],
);

/**
 * Idempotency for admin mutations: the first response to a key is the only
 * one. The client sends an Idempotency-Key header (a UUID made when the dialog
 * opens); a retry or double click finds this row and never records twice.
 */
export const idempotencyKeys = pgTable(
  'idempotency_keys',
  {
    id: id(),
    key: varchar('key', { length: 100 }).notNull(),
    adminId: uuid('admin_id').notNull(),
    route: varchar('route', { length: 120 }).notNull(),
    requestHash: varchar('request_hash', { length: 64 }).notNull(),
    responseJson: jsonb('response_json'),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('uq_idempotency_keys_admin_key').on(t.adminId, t.key),
    index('idx_idempotency_keys_created').on(t.createdAt),
  ],
);

/**
 * Customer notifications for shipment updates, written in the same
 * transaction as the update and sent by the worker after commit. One row per
 * recorded event at most (dedupe_key), so a retry can never notify twice.
 */
export const shipmentNotificationOutbox = pgTable(
  'shipment_notification_outbox',
  {
    id: id(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    shipmentId: uuid('shipment_id')
      .notNull()
      .references(() => courierShipments.id, { onDelete: 'cascade' }),
    eventId: uuid('event_id').references(() => courierTrackingEvents.id, { onDelete: 'set null' }),
    /** shipped | out_for_delivery | delivery_failed | delivered | on_hold */
    kind: varchar('kind', { length: 30 }).notNull(),
    dedupeKey: varchar('dedupe_key', { length: 200 }).notNull().unique(),
    /** pending → sending → sent | failed | skipped */
    status: varchar('status', { length: 20 }).notNull().default('pending'),
    attempts: integer('attempts').notNull().default(0),
    /** Customer-safe values only (partner, AWB, link, message). */
    payload: jsonb('payload').notNull().default({}),
    lastError: text('last_error'),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index('idx_shipment_outbox_status').on(t.status, t.createdAt)],
);

