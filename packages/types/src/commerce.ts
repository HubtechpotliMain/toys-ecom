import { z } from 'zod';
import { addressSchema } from './common';
import type { CardView, CheckoutView } from './product-view';

export const addToCartSchema = z.object({
  variantId: z.string().uuid(),
  quantity: z.number().int().min(1).max(99),
});

export const updateCartItemSchema = z.object({
  quantity: z.number().int().min(1).max(99),
});

export const applyCouponSchema = z.object({
  code: z.string().min(1).max(50),
});

export const cartMetaSchema = z.object({
  giftMessage: z.string().max(500).optional(),
  specialInstructions: z.string().max(500).optional(),
  giftWrap: z.boolean().optional(),
});

export const cartPreviewSchema = z.object({
  couponCode: z.string().optional(),
  pincode: z.string().optional(),
  giftWrap: z.boolean().optional(),
  /** 'cod' prices the COD handling fee into the totals. */
  paymentMethod: z.enum(['online', 'cod']).optional(),
});

export const paymentMethodSchema = z.enum(['online', 'cod']);

export const checkoutValidateSchema = z.object({
  shippingAddress: addressSchema,
  billingAddress: addressSchema.optional(),
  couponCode: z.string().optional(),
  pincode: z.string().optional(),
  giftWrap: z.boolean().optional(),
  buyNowVariantId: z.string().uuid().optional(),
  buyNowQuantity: z.number().int().min(1).optional(),
  /** Prices the COD handling fee into the preview when 'cod'. */
  paymentMethod: paymentMethodSchema.optional(),
});

export const createOrderSchema = z.object({
  shippingAddress: addressSchema,
  billingAddress: addressSchema.optional(),
  couponCode: z.string().optional(),
  idempotencyKey: z.string().uuid(),
  notes: z.string().max(500).optional(),
  guestPhone: z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number').optional(),
  paymentMethod: paymentMethodSchema.default('online'),
  giftWrap: z.boolean().optional(),
  giftMessage: z.string().max(500).optional(),
  pincode: z.string().optional(),
  buyNowVariantId: z.string().uuid().optional(),
  buyNowQuantity: z.number().int().min(1).optional(),
});

export const checkoutStepSchema = z.enum(['address', 'delivery', 'payment', 'review']);

export const checkoutSessionSchema = z.object({
  step: checkoutStepSchema,
  addressId: z.string().uuid().optional(),
  shippingAddress: addressSchema.optional(),
  billingAddress: addressSchema.optional(),
  billingSameAsShipping: z.boolean().default(true),
  pincode: z.string().optional(),
  paymentMethod: paymentMethodSchema.default('online'),
  couponCode: z.string().optional(),
  giftWrap: z.boolean().default(false),
  giftMessage: z.string().max(500).optional(),
  notes: z.string().max(500).optional(),
  idempotencyKey: z.string().uuid(),
  orderId: z.string().uuid().optional(),
});

export const wishlistMergeSchema = z.object({
  variantIds: z.array(z.string().uuid()),
});

export type PaymentMethod = z.infer<typeof paymentMethodSchema>;
export type CheckoutStep = z.infer<typeof checkoutStepSchema>;
export type CheckoutSession = z.infer<typeof checkoutSessionSchema>;
export type AddToCartInput = z.infer<typeof addToCartSchema>;
export type CheckoutValidateInput = z.infer<typeof checkoutValidateSchema>;
export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type CartPreviewInput = z.infer<typeof cartPreviewSchema>;
export type CartMetaInput = z.infer<typeof cartMetaSchema>;

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'processing'
  | 'packed'
  | 'ready_to_ship'
  | 'shipped'
  | 'out_for_delivery'
  | 'delivered'
  | 'completed'
  | 'cancelled'
  | 'refunded'
  | 'failed'
  | 'partially_returned'
  | 'partially_refunded';

export type PaymentStatus = 'pending' | 'authorized' | 'captured' | 'failed' | 'refunded';

export type FulfillmentStatus = 'unfulfilled' | 'packed' | 'shipped' | 'delivered' | 'returned';

export interface AppliedCoupon {
  code: string;
  discount: string;
  type: string;
}

export interface CartTotals {
  mrp: string;
  subtotal: string;
  productDiscount: string;
  couponDiscount: string;
  shipping: string;
  tax: string;
  giftWrap: string;
  /**
   * Cash-on-delivery handling fee included in `grandTotal` — "0.00" unless the
   * totals were priced for COD. Prepaid orders never carry it.
   */
  codFee?: string;
  /** What choosing COD would add, for labelling the payment option. */
  codHandlingFee?: number;
  grandTotal: string;
  savings: string;
  freeShippingThreshold: number | null;
  amountToFreeShipping: number | null;
  /**
   * Set when the cart carries a coupon code that no longer applies (expired,
   * limit reached, minimum not met, deactivated…). The discount is 0 and the
   * storefront shows this reason instead of silently charging full price.
   */
  couponError?: string | null;
}

export interface CartItem {
  id: string;
  quantity: number;
  lineTotal: string;
  maxQuantity: number;
  lowStock: boolean;
  brandName: string | null;
  product: CheckoutView;
}

export interface SavedCartItem {
  id: string;
  quantity: number;
  product: CheckoutView;
}

export interface Cart {
  id: string;
  items: CartItem[];
  savedItems: SavedCartItem[];
  subtotal: string;
  itemCount: number;
  appliedCoupon: AppliedCoupon | null;
  giftMessage: string | null;
  specialInstructions: string | null;
  giftWrap: boolean;
  totals: CartTotals | null;
}

export interface WishlistItem {
  id: string;
  variantId: string;
  variantAttributes: Record<string, string>;
  addedAt: string;
  priceAtAdd: string | null;
  offerBadge: string | null;
  lowStock: boolean;
  card: CardView;
}

export interface CompareItem {
  productId: string;
  slug: string;
  name: string;
  imageUrl: string | null;
  basePrice: string;
  compareAtPrice: string | null;
  brandName: string | null;
  averageRating: number | null;
  reviewCount: number;
  inStock: boolean;
  ageMin: number | null;
  ageMax: number | null;
}

export interface OrderItemPreview {
  productName: string;
  imageUrl: string | null;
  productSlug: string | null;
  quantity: number;
}

export interface OrderSummary {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  totalAmount: string;
  createdAt: string;
  itemCount: number;
  /** Up to 3 items, for order-card thumbnails — see OrdersService.listOrders.
   * Named distinctly from OrderDetail's full `items: OrderItem[]` (which
   * extends this interface) so the two don't collide. */
  itemsPreview?: OrderItemPreview[];
}

export interface CheckoutValidation {
  cart: Cart;
  shippingAmount: string;
  /** COD handling fee included in `totalAmount` ("0.00" for prepaid). */
  codFee?: string;
  taxAmount: string;
  discountAmount: string;
  totalAmount: string;
  estimatedDeliveryDays: number | null;
  /** ISO calendar date calculated by the backend in Asia/Kolkata. */
  deliveryDate: string | null;
  deliverySource: 'shiprocket' | 'configured_sla' | null;
  couponApplied: boolean;
  couponCode: string | null;
  valid: boolean;
}

export interface PaymentSessionResponse {
  paymentSessionId: string;
  cashfreeOrderId: string;
  orderId: string;
  transactionId: string;
  /**
   * The Cashfree environment the session was created in. The frontend MUST
   * initialise the Cashfree SDK with this exact mode — a session created in
   * sandbox but opened with a production-mode SDK (or vice versa) is rejected
   * by Cashfree with `payment_session_id_invalid`. Making the backend the
   * single source of truth removes any chance of the two drifting apart.
   */
  paymentEnv: 'sandbox' | 'production';
}

export interface PaymentVerifyResponse {
  status: PaymentStatus;
  orderId: string;
  orderNumber: string;
  paymentStatus: PaymentStatus;
}

export interface OrderStatusEvent {
  id: string;
  eventType?: string;
  fromStatus: string | null;
  toStatus: string;
  paymentStatusFrom?: string | null;
  paymentStatusTo?: string | null;
  fulfillmentStatusFrom?: string | null;
  fulfillmentStatusTo?: string | null;
  actorType?: string;
  notes: string | null;
  createdAt: string;
}

export interface ShipmentInfo {
  awbCode: string | null;
  courierName: string | null;
  trackingUrl: string | null;
  estimatedDelivery: string | null;
}

export interface PincodeLookup {
  pincode: string;
  city: string;
  state: string;
  district: string | null;
}

/**
 * Guest → authenticated cart merge.
 *
 * `POST /cart/merge` keeps returning the canonical `Cart` it always returned —
 * every existing consumer (web `cartApi.merge`, mobile `cartApi.merge`) reads
 * only `Cart` fields and is unaffected. `merge` is additive: it reports what
 * the server had to drop or clamp so the storefront can tell the shopper
 * instead of silently losing a line.
 */
export type CartMergeRemovedReason =
  | 'product_inactive'
  | 'product_unpublished'
  | 'variant_unavailable'
  | 'out_of_stock';

export interface CartMergeRemovedItem {
  variantId: string;
  requestedQuantity: number;
  reason: CartMergeRemovedReason;
}

export interface CartMergeAdjustedItem {
  variantId: string;
  requestedQuantity: number;
  /** What the line actually holds after merging and clamping. */
  finalQuantity: number;
  reason: 'limited_stock' | 'max_quantity';
}

export interface CartMergeSummary {
  /** False when there was nothing to merge — no guest cart, or already merged. */
  merged: boolean;
  mergedItemCount: number;
  mergedSavedCount: number;
  removedItems: CartMergeRemovedItem[];
  adjustedItems: CartMergeAdjustedItem[];
  couponPromoted: boolean;
}

export type CartMergeResult = Cart & { merge: CartMergeSummary };
