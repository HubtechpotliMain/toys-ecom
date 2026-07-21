export const COUPON_TYPES = [
  'percentage',
  'fixed',
  'free_shipping',
  'buy_x_get_y',
] as const;

export const COUPON_CATEGORIES = [
  'standard',
  'first_order',
  'birthday',
  'festival',
  'referral',
  'employee',
  'vip',
] as const;

export const PROMOTION_TYPES = [
  'flash_sale',
  'festival',
  'clearance',
  'seasonal',
  'happy_hour',
  'weekend',
  'midnight',
  'launch',
  'limited_time',
] as const;

export const APPLICABILITY_ENTITY_TYPES = [
  'product',
  'category',
  'brand',
  'collection',
  'customer_group',
] as const;

export const MARKETING_EVENT_TYPES = [
  'customer.registered',
  'order.placed',
  'order.delivered',
  'cart.abandoned',
  'cart.updated',
  'wishlist.updated',
  'customer.birthday',
  'product.low_stock',
  'product.back_in_stock',
  'product.price_drop',
  'coupon.applied',
  'referral.completed',
  'campaign.sent',
  'campaign.converted',
] as const;

export type CouponType = (typeof COUPON_TYPES)[number];
export type CouponCategory = (typeof COUPON_CATEGORIES)[number];
export type PromotionType = (typeof PROMOTION_TYPES)[number];

export interface CartLineItem {
  productId: string;
  categoryId?: string | null;
  brandId?: string | null;
  collectionIds?: string[];
  price: string;
  quantity: number;
}

export interface CouponValidationResult {
  code: string;
  type: string;
  category: string;
  discount: string;
  freeShipping: boolean;
  couponId: string;
  message?: string;
}

export interface DiscountContext {
  subtotal: number;
  lineItems: CartLineItem[];
  userId?: string;
  isFirstOrder?: boolean;
  shippingAmount?: number;
}
