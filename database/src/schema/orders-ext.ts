import {
  pgTable,
  varchar,
  text,
  integer,
  numeric,
  uuid,
  jsonb,
  timestamp,
  index,
  boolean,
} from 'drizzle-orm/pg-core';
import { id, timestamps, metadataColumn } from './_shared';
import { users } from './auth';
import { orders } from './commerce';
import { productVariants } from './catalog';
import { transactions, invoices } from './payments';
import { warehouses } from './inventory';

export const orderStatusHistory = pgTable(
  'order_status_history',
  {
    id: id(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    eventType: varchar('event_type', { length: 30 }).notNull().default('status_change'),
    fromStatus: varchar('from_status', { length: 30 }),
    toStatus: varchar('to_status', { length: 30 }).notNull(),
    paymentStatusFrom: varchar('payment_status_from', { length: 30 }),
    paymentStatusTo: varchar('payment_status_to', { length: 30 }),
    fulfillmentStatusFrom: varchar('fulfillment_status_from', { length: 30 }),
    fulfillmentStatusTo: varchar('fulfillment_status_to', { length: 30 }),
    actorType: varchar('actor_type', { length: 20 }).notNull().default('system'),
    actorId: uuid('actor_id'),
    notes: text('notes'),
    metadata: jsonb('metadata').notNull().default({}),
    ipAddress: varchar('ip_address', { length: 45 }),
    createdBy: uuid('created_by'),
    createdAt: timestamps.createdAt,
  },
  (table) => [
    index('idx_order_status_history_order').on(table.orderId, table.createdAt),
    index('idx_order_status_history_event').on(table.eventType),
  ],
);

export const returns = pgTable(
  'returns',
  {
    id: id(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id),
    userId: uuid('user_id').references(() => users.id),
    warehouseId: uuid('warehouse_id').references(() => warehouses.id),
    returnNumber: varchar('return_number', { length: 30 }),
    returnType: varchar('return_type', { length: 20 }).notNull().default('return'),
    status: varchar('status', { length: 30 }).notNull().default('requested'),
    reason: text('reason').notNull(),
    notes: text('notes'),
    reviewedBy: uuid('reviewed_by'),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    pickupScheduledAt: timestamp('pickup_scheduled_at', { withTimezone: true }),
    receivedAt: timestamp('received_at', { withTimezone: true }),
    qcCompletedAt: timestamp('qc_completed_at', { withTimezone: true }),
    qcNotes: text('qc_notes'),
    rejectionReason: text('rejection_reason'),
    ...metadataColumn,
    ...timestamps,
  },
  (table) => [
    index('idx_returns_order').on(table.orderId),
    index('idx_returns_status').on(table.status),
    index('idx_returns_number').on(table.returnNumber),
  ],
);

export const returnItems = pgTable(
  'return_items',
  {
    id: id(),
    returnId: uuid('return_id')
      .notNull()
      .references(() => returns.id, { onDelete: 'cascade' }),
    orderItemId: uuid('order_item_id').notNull(),
    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id),
    quantity: integer('quantity').notNull(),
    reason: text('reason'),
    qcDisposition: varchar('qc_disposition', { length: 30 }),
    qcNotes: text('qc_notes'),
    restocked: boolean('restocked').notNull().default(false),
    ...timestamps,
  },
  (table) => [index('idx_return_items_return').on(table.returnId)],
);

export const refunds = pgTable(
  'refunds',
  {
    id: id(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id),
    returnId: uuid('return_id').references(() => returns.id),
    paymentId: uuid('payment_id').references(() => transactions.id),
    refundNumber: varchar('refund_number', { length: 30 }),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    refundType: varchar('refund_type', { length: 20 }).notNull().default('full'),
    refundMethod: varchar('refund_method', { length: 30 }).notNull().default('original'),
    reason: text('reason'),
    status: varchar('status', { length: 20 }).notNull().default('pending'),
    providerRefundId: varchar('provider_refund_id', { length: 100 }),
    processedAt: timestamp('processed_at', { withTimezone: true }),
    createdBy: uuid('created_by'),
    ...timestamps,
  },
  (table) => [
    index('idx_refunds_order').on(table.orderId),
    index('idx_refunds_payment').on(table.paymentId),
    index('idx_refunds_return').on(table.returnId),
    index('idx_refunds_status').on(table.status),
  ],
);

export const exchanges = pgTable(
  'exchanges',
  {
    id: id(),
    returnId: uuid('return_id')
      .notNull()
      .references(() => returns.id, { onDelete: 'cascade' }),
    originalVariantId: uuid('original_variant_id')
      .notNull()
      .references(() => productVariants.id),
    replacementVariantId: uuid('replacement_variant_id')
      .notNull()
      .references(() => productVariants.id),
    quantity: integer('quantity').notNull().default(1),
    status: varchar('status', { length: 30 }).notNull().default('pending'),
    notes: text('notes'),
    ...timestamps,
  },
  (table) => [index('idx_exchanges_return').on(table.returnId)],
);

export const creditNotes = pgTable(
  'credit_notes',
  {
    id: id(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id),
    refundId: uuid('refund_id').references(() => refunds.id),
    invoiceId: uuid('invoice_id').references(() => invoices.id),
    creditNoteNumber: varchar('credit_note_number', { length: 30 }).notNull().unique(),
    pdfUrl: text('pdf_url'),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    taxAmount: numeric('tax_amount', { precision: 12, scale: 2 }).notNull().default('0'),
    reason: text('reason'),
    lineItems: jsonb('line_items').notNull().default([]),
    billingDetails: jsonb('billing_details').notNull().default({}),
    gstin: varchar('gstin', { length: 15 }),
    /** Supplier identity of the invoice this note corrects (see invoices.seller_snapshot). */
    sellerSnapshot: jsonb('seller_snapshot'),
    status: varchar('status', { length: 20 }).notNull().default('issued'),
    issuedAt: timestamp('issued_at', { withTimezone: true }).notNull().defaultNow(),
    createdBy: uuid('created_by'),
    ...timestamps,
  },
  (table) => [
    index('idx_credit_notes_order').on(table.orderId),
    index('idx_credit_notes_refund').on(table.refundId),
  ],
);
