import { z } from 'zod';
import { addressSchema } from './common';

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

export const checkoutValidateSchema = z.object({
  shippingAddress: addressSchema,
  billingAddress: addressSchema.optional(),
  couponCode: z.string().optional(),
});

export const createOrderSchema = z.object({
  shippingAddress: addressSchema,
  billingAddress: addressSchema.optional(),
  couponCode: z.string().optional(),
  idempotencyKey: z.string().uuid(),
  notes: z.string().max(500).optional(),
});

export type AddToCartInput = z.infer<typeof addToCartSchema>;
export type CheckoutValidateInput = z.infer<typeof checkoutValidateSchema>;
export type CreateOrderInput = z.infer<typeof createOrderSchema>;

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'processing'
  | 'shipped'
  | 'delivered'
  | 'cancelled'
  | 'refunded';

export type PaymentStatus = 'pending' | 'authorized' | 'captured' | 'failed' | 'refunded';

export interface CartItem {
  id: string;
  variantId: string;
  productName: string;
  variantAttributes: Record<string, string>;
  price: string;
  quantity: number;
  imageUrl: string | null;
}

export interface Cart {
  id: string;
  items: CartItem[];
  subtotal: string;
  itemCount: number;
}

export interface OrderSummary {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  totalAmount: string;
  createdAt: string;
  itemCount: number;
}
