import {
  pgTable,
  varchar,
  text,
  boolean,
  numeric,
  uuid,
  jsonb,
  timestamp,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { id, timestamps } from './_shared';
import { orders } from './commerce';

export const transactions = pgTable(
  'transactions',
  {
    id: id(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id),
    cashfreeOrderId: varchar('cashfree_order_id', { length: 255 }),
    cashfreePaymentId: varchar('cashfree_payment_id', { length: 255 }),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    currency: varchar('currency', { length: 3 }).notNull().default('INR'),
    status: varchar('status', { length: 30 }).notNull().default('pending'),
    paymentMethod: varchar('payment_method', { length: 50 }),
    paymentSessionId: varchar('payment_session_id', { length: 255 }),
    ...timestamps,
  },
  (table) => [
    index('idx_transactions_order').on(table.orderId),
    // Unique constraints prevent duplicate payment records at the DB layer.
    uniqueIndex('uq_transactions_cashfree_order').on(table.cashfreeOrderId),
    uniqueIndex('uq_transactions_cashfree_payment').on(table.cashfreePaymentId),
  ],
);

export const paymentLogs = pgTable(
  'payment_logs',
  {
    id: id(),
    transactionId: uuid('transaction_id').references(() => transactions.id),
    orderId: uuid('order_id').references(() => orders.id),
    event: varchar('event', { length: 100 }).notNull(),
    status: varchar('status', { length: 30 }).notNull(),
    requestPayload: jsonb('request_payload'),
    responsePayload: jsonb('response_payload'),
    errorMessage: text('error_message'),
    ...timestamps,
  },
  (table) => [
    index('idx_payment_logs_order').on(table.orderId),
    index('idx_payment_logs_transaction').on(table.transactionId),
  ],
);

export const cashfreeWebhooks = pgTable(
  'cashfree_webhooks',
  {
    id: id(),
    eventId: varchar('event_id', { length: 255 }).notNull().unique(),
    eventType: varchar('event_type', { length: 100 }).notNull(),
    orderId: uuid('order_id').references(() => orders.id),
    payload: jsonb('payload').notNull(),
    signatureValid: boolean('signature_valid').notNull(),
    processedAt: timestamp('processed_at', { withTimezone: true }),
    ...timestamps,
  },
  (table) => [index('idx_cashfree_webhooks_order').on(table.orderId)],
);

export const invoices = pgTable(
  'invoices',
  {
    id: id(),
    orderId: uuid('order_id')
      .notNull()
      .unique()
      .references(() => orders.id),
    invoiceNumber: varchar('invoice_number', { length: 30 }).notNull().unique(),
    pdfUrl: text('pdf_url'),
    gstin: varchar('gstin', { length: 15 }),
    billingDetails: jsonb('billing_details').notNull(),
    lineItems: jsonb('line_items').notNull(),
    subtotal: numeric('subtotal', { precision: 12, scale: 2 }).notNull(),
    taxAmount: numeric('tax_amount', { precision: 12, scale: 2 }).notNull(),
    totalAmount: numeric('total_amount', { precision: 12, scale: 2 }).notNull(),
    /**
     * Business issue date, pinned when the invoice is first generated.
     *
     * The PDF used to read `orders.created_at` at render time. That is the
     * right event, but nothing recorded it on the invoice, so the document's
     * date was a derived value rather than a stored fact.
     */
    issuedAt: timestamp('issued_at', { withTimezone: true }),
    /**
     * Supplier identity at issuance (name, GSTIN, address). Rendering and any
     * later credit note read this, never the live business identity, so a change
     * of legal entity cannot re-label a historical invoice.
     */
    sellerSnapshot: jsonb('seller_snapshot'),
    ...timestamps,
  },
  (table) => [index('idx_invoices_order').on(table.orderId)],
);
