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
    userId: uuid('user_id')
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: 'cascade' }),
    shareToken: varchar('share_token', { length: 64 }),
    isPublic: boolean('is_public').notNull().default(false),
    ...timestamps,
  },
  (table) => [index('idx_wishlists_user').on(table.userId)],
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
  ],
);

export const coupons = pgTable(
  'coupons',
  {
    id: id(),
    code: varchar('code', { length: 50 }).notNull().unique(),
    description: text('description'),
    type: varchar('type', { length: 20 }).notNull(),
    value: numeric('value', { precision: 12, scale: 2 }).notNull(),
    minOrderAmount: numeric('min_order_amount', { precision: 12, scale: 2 }),
    maxDiscount: numeric('max_discount', { precision: 12, scale: 2 }),
    usageLimit: integer('usage_limit'),
    usageCount: integer('usage_count').notNull().default(0),
    perUserLimit: integer('per_user_limit').default(1),
    startsAt: timestamp('starts_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    isActive: boolean('is_active').notNull().default(true),
    ...auditColumns,
    ...timestamps,
    ...softDelete,
  },
  (table) => [index('idx_coupons_code').on(table.code)],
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
    subtotal: numeric('subtotal', { precision: 12, scale: 2 }).notNull(),
    discountAmount: numeric('discount_amount', { precision: 12, scale: 2 })
      .notNull()
      .default('0'),
    shippingAmount: numeric('shipping_amount', { precision: 12, scale: 2 })
      .notNull()
      .default('0'),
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
    guestEmail: varchar('guest_email', { length: 255 }),
    guestId: varchar('guest_id', { length: 255 }),
    paymentMethod: varchar('payment_method', { length: 20 }).notNull().default('online'),
    reservationExpiresAt: timestamp('reservation_expires_at', { withTimezone: true }),
    notes: text('notes'),
    ...metadataColumn,
    ...timestamps,
  },
  (table) => [
    index('idx_orders_user_created').on(table.userId, table.createdAt),
    index('idx_orders_status').on(table.status, table.createdAt),
    index('idx_orders_number').on(table.orderNumber),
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
    gstRate: numeric('gst_rate', { precision: 5, scale: 2 }).notNull(),
    hsnCode: varchar('hsn_code', { length: 20 }),
    ...timestamps,
  },
  (table) => [index('idx_order_items_order').on(table.orderId)],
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
