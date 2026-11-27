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
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { id, timestamps } from './_shared';
import { orders } from './commerce';

// ─── Multi-courier shipping (Amazon Shipping + Shiprocket + future providers) ──
//
// Strictly additive: new tables only, no new columns on existing tables, so a
// skipped migration can never break order or shipment INSERTs (Drizzle lists
// every mapped column). The legacy `shiprocket_orders` flow is untouched.

/** Non-secret, per-provider operating settings. Credentials live in the environment. */
export const courierProviderSettings = pgTable('courier_provider_settings', {
  id: id(),
  provider: varchar('provider', { length: 40 }).notNull().unique(),
  enabled: boolean('enabled').notNull().default(false),
  /** Courier-specific volumetric divisor / slab / rounding; null = use the code default. */
  volumetricDivisor: integer('volumetric_divisor'),
  weightSlabGrams: integer('weight_slab_grams'),
  weightRounding: varchar('weight_rounding', { length: 20 }),
  /** Set only by a real successful API round-trip, never by an admin toggle. */
  lastVerifiedAt: timestamp('last_verified_at', { withTimezone: true }),
  lastSuccessAt: timestamp('last_success_at', { withTimezone: true }),
  lastErrorAt: timestamp('last_error_at', { withTimezone: true }),
  lastError: text('last_error'),
  /** Environment the last verification ran against — blocks sandbox/production mixing. */
  verifiedEnvironment: varchar('verified_environment', { length: 20 }),
  settings: jsonb('settings').notNull().default({}),
  updatedBy: uuid('updated_by'),
  ...timestamps,
});

/** Reusable parcel presets ("Small box 20×15×10"), editable by admins. */
export const courierPackageTemplates = pgTable(
  'courier_package_templates',
  {
    id: id(),
    name: varchar('name', { length: 80 }).notNull(),
    packageType: varchar('package_type', { length: 20 }).notNull().default('BOX'),
    material: varchar('material', { length: 80 }),
    lengthCm: numeric('length_cm', { precision: 8, scale: 2 }).notNull(),
    widthCm: numeric('width_cm', { precision: 8, scale: 2 }).notNull(),
    heightCm: numeric('height_cm', { precision: 8, scale: 2 }).notNull(),
    /** Empty-carton weight, added to the contents when suggesting a packed weight. */
    tareGrams: integer('tare_grams').notNull().default(0),
    active: boolean('active').notNull().default(true),
    createdBy: uuid('created_by'),
    ...timestamps,
  },
  (t) => [uniqueIndex('uq_courier_package_templates_name').on(sql`lower(${t.name})`)],
);

/** The admin-entered final packed parcel(s) for an order. One row per order. */
export const orderShipmentPackages = pgTable('order_shipment_packages', {
  id: id(),
  orderId: uuid('order_id')
    .notNull()
    .unique()
    .references(() => orders.id, { onDelete: 'cascade' }),
  /** NormalizedPackage[] in grams/cm, plus what was typed. */
  packages: jsonb('packages').notNull(),
  /** Hash of the measurements; a quote is only valid for the hash it was fetched with. */
  packageHash: varchar('package_hash', { length: 64 }).notNull(),
  /** Catalogue-derived estimate at the time of entry — kept apart from the packed figures. */
  catalogueEstimate: jsonb('catalogue_estimate'),
  revision: integer('revision').notNull().default(1),
  updatedBy: uuid('updated_by'),
  ...timestamps,
});

/** Append-only history of every package edit: who, when, why, before and after. */
export const orderShipmentPackageRevisions = pgTable(
  'order_shipment_package_revisions',
  {
    id: id(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    revision: integer('revision').notNull(),
    before: jsonb('before'),
    after: jsonb('after').notNull(),
    reason: varchar('reason', { length: 300 }),
    acknowledgedWarnings: jsonb('acknowledged_warnings').notNull().default([]),
    changedBy: uuid('changed_by'),
    ...timestamps,
  },
  (t) => [index('idx_pkg_revisions_order').on(t.orderId, t.revision)],
);

/** A persisted rate quote. Booking references this row, never a client-supplied price. */
export const courierQuotes = pgTable(
  'courier_quotes',
  {
    id: id(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    provider: varchar('provider', { length: 40 }).notNull(),
    courierId: varchar('courier_id', { length: 100 }).notNull(),
    courierName: varchar('courier_name', { length: 150 }).notNull(),
    serviceId: varchar('service_id', { length: 100 }),
    serviceName: varchar('service_name', { length: 150 }),
    /** Provider handle needed to book (Amazon requestToken). */
    providerRequestRef: text('provider_request_ref'),
    /** Provider rate id (Amazon rateId; Shiprocket courier_company_id). */
    providerRateRef: varchar('provider_rate_ref', { length: 200 }),
    totalCharge: numeric('total_charge', { precision: 12, scale: 2 }).notNull(),
    codAmount: numeric('cod_amount', { precision: 12, scale: 2 }).notNull().default('0'),
    packageHash: varchar('package_hash', { length: 64 }).notNull(),
    /** For "cheapest provider by PIN code" without re-reading the order. */
    destinationPincode: varchar('destination_pincode', { length: 10 }),
    destinationState: varchar('destination_state', { length: 100 }),
    /** Normalized ShippingRate, as shown to the admin. */
    rate: jsonb('rate').notNull(),
    /** Provider's own response for this rate, for support and reconciliation. */
    rawRate: jsonb('raw_rate'),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    bookedAt: timestamp('booked_at', { withTimezone: true }),
    createdBy: uuid('created_by'),
    ...timestamps,
  },
  (t) => [
    index('idx_courier_quotes_order').on(t.orderId, t.createdAt),
    index('idx_courier_quotes_provider').on(t.provider),
  ],
);

/**
 * A booking at a non-legacy courier (Amazon today). Shiprocket bookings continue
 * to live in `shiprocket_orders`; the unified read model joins both.
 */
export const courierShipments = pgTable(
  'courier_shipments',
  {
    id: id(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id),
    provider: varchar('provider', { length: 40 }).notNull(),
    quoteId: uuid('quote_id').references(() => courierQuotes.id),
    /** `${orderId}:${quoteId}` — one booking attempt per quote, ever. */
    idempotencyKey: varchar('idempotency_key', { length: 200 }).notNull().unique(),
    status: varchar('status', { length: 30 }).notNull().default('BOOKING'),
    providerShipmentId: varchar('provider_shipment_id', { length: 200 }),
    trackingId: varchar('tracking_id', { length: 100 }),
    carrierId: varchar('carrier_id', { length: 100 }),
    carrierName: varchar('carrier_name', { length: 150 }),
    serviceName: varchar('service_name', { length: 150 }),
    packageSnapshot: jsonb('package_snapshot').notNull(),
    chargeableSnapshot: jsonb('chargeable_snapshot'),
    paymentMode: varchar('payment_mode', { length: 10 }).notNull(),
    destinationPincode: varchar('destination_pincode', { length: 10 }),
    destinationState: varchar('destination_state', { length: 100 }),
    codAmount: numeric('cod_amount', { precision: 12, scale: 2 }).notNull().default('0'),
    // Four distinct prices; never conflated.
    quotedTotal: numeric('quoted_total', { precision: 12, scale: 2 }),
    confirmedTotal: numeric('confirmed_total', { precision: 12, scale: 2 }),
    invoicedTotal: numeric('invoiced_total', { precision: 12, scale: 2 }),
    invoicedNote: text('invoiced_note'),
    invoicedAt: timestamp('invoiced_at', { withTimezone: true }),
    /** Weight the courier says it billed, once known, for the discrepancy report. */
    courierBilledGrams: integer('courier_billed_grams'),
    uncertainReason: text('uncertain_reason'),
    cancelReason: text('cancel_reason'),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    deliveredAt: timestamp('delivered_at', { withTimezone: true }),
    lastTrackedAt: timestamp('last_tracked_at', { withTimezone: true }),
    trackingSyncError: text('tracking_sync_error'),
    bookedBy: uuid('booked_by'),
    ...timestamps,
  },
  (t) => [
    // One live booking per order. Cancelled / failed bookings release the slot.
    uniqueIndex('uq_courier_shipments_active_order')
      .on(t.orderId)
      .where(sql`status NOT IN ('CANCELLED', 'FAILED')`),
    index('idx_courier_shipments_tracking').on(t.trackingId),
    index('idx_courier_shipments_status').on(t.status),
    index('idx_courier_shipments_provider').on(t.provider, t.createdAt),
    // 0099: the manual "needs update" view, and one live manual booking per AWB.
    index('idx_courier_shipments_provider_status_tracked').on(t.provider, t.status, t.lastTrackedAt),
    uniqueIndex('uq_courier_shipments_manual_live_awb')
      .on(sql`upper(${t.trackingId})`)
      .where(sql`provider = 'manual' AND status NOT IN ('CANCELLED', 'FAILED') AND tracking_id IS NOT NULL`),
  ],
);

/** Every provider call that tried to create a booking — the forensic trail for timeouts. */
export const courierBookingAttempts = pgTable(
  'courier_booking_attempts',
  {
    id: id(),
    shipmentId: uuid('shipment_id')
      .notNull()
      .references(() => courierShipments.id, { onDelete: 'cascade' }),
    outcome: varchar('outcome', { length: 20 }).notNull(),
    httpStatus: integer('http_status'),
    errorCode: varchar('error_code', { length: 100 }),
    message: text('message'),
    durationMs: integer('duration_ms'),
    ...timestamps,
  },
  (t) => [index('idx_courier_attempts_shipment').on(t.shipmentId)],
);

/** Provider-issued documents, stored byte-for-byte as received. */
export const courierDocuments = pgTable(
  'courier_documents',
  {
    id: id(),
    shipmentId: uuid('shipment_id')
      .notNull()
      .references(() => courierShipments.id, { onDelete: 'cascade' }),
    type: varchar('type', { length: 20 }).notNull(),
    format: varchar('format', { length: 10 }).notNull(),
    r2Key: text('r2_key').notNull(),
    sha256: varchar('sha256', { length: 64 }).notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    ...timestamps,
  },
  (t) => [uniqueIndex('uq_courier_documents_shipment_type_format').on(t.shipmentId, t.type, t.format)],
);

/** Immutable tracking history. Rows are only ever inserted. */
export const courierTrackingEvents = pgTable(
  'courier_tracking_events',
  {
    id: id(),
    shipmentId: uuid('shipment_id')
      .notNull()
      .references(() => courierShipments.id, { onDelete: 'cascade' }),
    providerCode: varchar('provider_code', { length: 100 }).notNull(),
    /** Normalized status this event maps to; null when the code is not mapped. */
    normalizedStatus: varchar('normalized_status', { length: 30 }),
    description: text('description'),
    location: varchar('location', { length: 255 }),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull(),
    /** Hash of (shipment, code, time, location) so a re-poll never duplicates an event. */
    dedupeKey: varchar('dedupe_key', { length: 64 }).notNull(),
    rawPayload: jsonb('raw_payload'),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('uq_courier_tracking_dedupe').on(t.shipmentId, t.dedupeKey),
    index('idx_courier_tracking_shipment_time').on(t.shipmentId, t.occurredAt),
  ],
);
