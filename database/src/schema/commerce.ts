import {
  pgTable,
  varchar,
  text,
  boolean,
  integer,
  numeric,
  uuid,
  jsonb,
  timestamp,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';
import { id, timestamps, softDelete, auditColumns, metadataColumn } from './_shared';
import { users } from './auth';
import { productVariants } from './catalog';

export const carts = pgTable(
  'carts',
  {
    id: id(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
    guestId: varchar('guest_id', { length: 255 }),
    couponCode: varchar('coupon_code', { length: 50 }),
    giftMessage: text('gift_message'),
    specialInstructions: text('special_instructions'),
    giftWrap: boolean('gift_wrap').notNull().default(false),
    ...timestamps,
  },
  (table) => [
    index('idx_carts_user').on(table.userId),
    index('idx_carts_guest').on(table.guestId),
  ],
);

export const cartItems = pgTable(
  'cart_items',
  {
    id: id(),
    cartId: uuid('cart_id')
      .notNull()
      .references(() => carts.id, { onDelete: 'cascade' }),
    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id),
    quantity: integer('quantity').notNull().default(1),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_cart_variant').on(table.cartId, table.variantId),
    index('idx_cart_items_cart').on(table.cartId),
    index('idx_cart_items_variant').on(table.variantId),
  ],
);

export const cartSavedItems = pgTable(
  'cart_saved_items',
  {
    id: id(),
    cartId: uuid('cart_id')
      .notNull()
      .references(() => carts.id, { onDelete: 'cascade' }),
    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id),
    quantity: integer('quantity').notNull().default(1),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_cart_saved_variant').on(table.cartId, table.variantId),
    index('idx_cart_saved_items_cart').on(table.cartId),
  ],
);

export const wishlists = pgTable(
  'wishlists',
  {
    id: id(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
    guestId: varchar('guest_id', { length: 255 }),
    shareToken: varchar('share_token', { length: 64 }),
    isPublic: boolean('is_public').notNull().default(false),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_wishlists_user').on(table.userId),
    uniqueIndex('uq_wishlists_guest').on(table.guestId),
    index('idx_wishlists_user').on(table.userId),
    index('idx_wishlists_guest').on(table.guestId),
  ],
);

export const wishlistItems = pgTable(
  'wishlist_items',
  {
    id: id(),
    wishlistId: uuid('wishlist_id')
      .notNull()
      .references(() => wishlists.id, { onDelete: 'cascade' }),
    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id),
    priceAtAdd: numeric('price_at_add', { precision: 12, scale: 2 }),
    notifyPriceDrop: boolean('notify_price_drop').notNull().default(false),
    notifyBackInStock: boolean('notify_back_in_stock').notNull().default(false),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_wishlist_variant').on(table.wishlistId, table.variantId),
    index('idx_wishlist_items_wishlist').on(table.wishlistId),
    index('idx_wishlist_items_variant').on(table.variantId),
  ],
);

export const coupons = pgTable(
  'coupons',
  {
    id: id(),
    code: varchar('code', { length: 50 }).notNull().unique(),
    name: varchar('name', { length: 255 }),
    description: text('description'),
    type: varchar('type', { length: 30 }).notNull(),
    category: varchar('category', { length: 30 }).notNull().default('standard'),
    value: numeric('value', { precision: 12, scale: 2 }).notNull(),
    minOrderAmount: numeric('min_order_amount', { precision: 12, scale: 2 }),
    maxDiscount: numeric('max_discount', { precision: 12, scale: 2 }),
    usageLimit: integer('usage_limit'),
    usageCount: integer('usage_count').notNull().default(0),
    perUserLimit: integer('per_user_limit').default(1),
    isStackable: boolean('is_stackable').notNull().default(false),
    stackGroup: varchar('stack_group', { length: 50 }),
    buyX: integer('buy_x'),
    getY: integer('get_y'),
    startsAt: timestamp('starts_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    isActive: boolean('is_active').notNull().default(true),
    ...metadataColumn,
    ...auditColumns,
    ...timestamps,
    ...softDelete,
  },
  (table) => [
    index('idx_coupons_code').on(table.code),
    index('idx_coupons_category').on(table.category, table.isActive),
  ],
);

/** Product/category/brand/collection/customer-group scoping for coupons */
export const couponApplicability = pgTable(
  'coupon_applicability',
  {
    id: id(),
    couponId: uuid('coupon_id')
      .notNull()
      .references(() => coupons.id, { onDelete: 'cascade' }),
    entityType: varchar('entity_type', { length: 30 }).notNull(),
    entityId: uuid('entity_id').notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_coupon_applicability').on(table.couponId, table.entityType, table.entityId),
    index('idx_coupon_applicability_coupon').on(table.couponId),
    index('idx_coupon_applicability_entity').on(table.entityType, table.entityId),
  ],
);

export const couponUsage = pgTable(
  'coupon_usage',
  {
    id: id(),
    couponId: uuid('coupon_id')
      .notNull()
      .references(() => coupons.id),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    orderId: uuid('order_id'),
    discountAmount: numeric('discount_amount', { precision: 12, scale: 2 }).notNull(),
    ...timestamps,
  },
  (table) => [
    index('idx_coupon_usage_coupon').on(table.couponId),
    index('idx_coupon_usage_user').on(table.userId),
  ],
);

export const orders = pgTable(
  'orders',
  {
    id: id(),
    orderNumber: varchar('order_number', { length: 20 }).notNull().unique(),
    userId: uuid('user_id').references(() => users.id),
    status: varchar('status', { length: 30 }).notNull().default('pending'),
    paymentStatus: varchar('payment_status', { length: 30 }).notNull().default('pending'),
    fulfillmentStatus: varchar('fulfillment_status', { length: 30 })
      .notNull()
      .default('unfulfilled'),
    warehouseId: uuid('warehouse_id'),
    channel: varchar('channel', { length: 30 }).notNull().default('web'),
    tags: jsonb('tags').notNull().default([]),
    subtotal: numeric('subtotal', { precision: 12, scale: 2 }).notNull(),
    discountAmount: numeric('discount_amount', { precision: 12, scale: 2 })
      .notNull()
      .default('0'),
    shippingAmount: numeric('shipping_amount', { precision: 12, scale: 2 })
      .notNull()
      .default('0'),
    /**
     * Cash-on-delivery handling fee actually charged, included in
     * `total_amount`. Snapshotted per order so a later policy change never
     * rewrites history. Always 0 for prepaid orders.
     */
    codFee: numeric('cod_fee', { precision: 12, scale: 2 }).notNull().default('0'),
    taxAmount: numeric('tax_amount', { precision: 12, scale: 2 }).notNull().default('0'),
    cgst: numeric('cgst', { precision: 12, scale: 2 }).notNull().default('0'),
    sgst: numeric('sgst', { precision: 12, scale: 2 }).notNull().default('0'),
    igst: numeric('igst', { precision: 12, scale: 2 }).notNull().default('0'),
    totalAmount: numeric('total_amount', { precision: 12, scale: 2 }).notNull(),
    currency: varchar('currency', { length: 3 }).notNull().default('INR'),
    shippingAddress: jsonb('shipping_address').notNull(),
    billingAddress: jsonb('billing_address').notNull(),
    couponId: uuid('coupon_id').references(() => coupons.id),
    idempotencyKey: varchar('idempotency_key', { length: 255 }).unique(),
    guestPhone: varchar('guest_phone', { length: 15 }),
    guestId: varchar('guest_id', { length: 255 }),
    paymentMethod: varchar('payment_method', { length: 20 }).notNull().default('online'),
    reservationExpiresAt: timestamp('reservation_expires_at', { withTimezone: true }),
    /**
     * Set when this order's reserved stock was converted into a sale. Non-null
     * means the units have left available stock, so cancelling must restock
     * them rather than release a reservation that no longer exists.
     */
    stockCommittedAt: timestamp('stock_committed_at', { withTimezone: true }),
    /**
     * Claim marker for the restock path. Written by a single conditional
     * UPDATE so repeated or concurrent cancellations restock exactly once —
     * the same claim-first rule `claimReservationsByOrder` uses for releases.
     */
    stockRestoredAt: timestamp('stock_restored_at', { withTimezone: true }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    notes: text('notes'),
    ...metadataColumn,
    ...timestamps,
  },
  (table) => [
    index('idx_orders_user_created').on(table.userId, table.createdAt),
    index('idx_orders_status').on(table.status, table.createdAt),
    index('idx_orders_payment_status').on(table.paymentStatus),
    index('idx_orders_number').on(table.orderNumber),
    index('idx_orders_warehouse').on(table.warehouseId),
    index('idx_orders_channel').on(table.channel),
    index('idx_orders_created_at').on(table.createdAt),
    index('idx_orders_payment_method_created').on(table.paymentMethod, table.createdAt),
    index('idx_orders_fulfillment_created').on(table.fulfillmentStatus, table.createdAt),
    index('idx_orders_payment_status_created').on(table.paymentStatus, table.createdAt),
    index('idx_orders_warehouse_status_created').on(table.warehouseId, table.status, table.createdAt),
    index('idx_orders_guest_phone').on(table.guestPhone),
    index('idx_orders_updated_at').on(table.updatedAt),
    index('idx_orders_coupon').on(table.couponId),
  ],
);

export const orderItems = pgTable(
  'order_items',
  {
    id: id(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id),
    productName: varchar('product_name', { length: 255 }).notNull(),
    variantSku: varchar('variant_sku', { length: 100 }).notNull(),
    variantAttributes: jsonb('variant_attributes').notNull().default({}),
    quantity: integer('quantity').notNull(),
    unitPrice: numeric('unit_price', { precision: 12, scale: 2 }).notNull(),
    totalPrice: numeric('total_price', { precision: 12, scale: 2 }).notNull(),
    discountAmount: numeric('discount_amount', { precision: 12, scale: 2 }).notNull().default('0'),
    gstRate: numeric('gst_rate', { precision: 5, scale: 2 }).notNull(),
    hsnCode: varchar('hsn_code', { length: 20 }),
    warehouseId: uuid('warehouse_id'),
    reservedQuantity: integer('reserved_quantity').notNull().default(0),
    shippedQuantity: integer('shipped_quantity').notNull().default(0),
    returnedQuantity: integer('returned_quantity').notNull().default(0),
    refundedQuantity: integer('refunded_quantity').notNull().default(0),
    ...timestamps,
  },
  (table) => [
    index('idx_order_items_order').on(table.orderId),
    index('idx_order_items_warehouse').on(table.warehouseId),
    index('idx_order_items_variant').on(table.variantId),
  ],
);

export const cartsRelations = relations(carts, ({ one, many }) => ({
  user: one(users, { fields: [carts.userId], references: [users.id] }),
  items: many(cartItems),
  savedItems: many(cartSavedItems),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  user: one(users, { fields: [orders.userId], references: [users.id] }),
  items: many(orderItems),
  coupon: one(coupons, { fields: [orders.couponId], references: [coupons.id] }),
}));
