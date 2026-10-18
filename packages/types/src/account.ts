import { z } from 'zod';
import type { OrderStatusEvent, ShipmentInfo } from './commerce';

export type ReturnReason =
  | 'damaged'
  | 'wrong_product'
  | 'missing_item'
  | 'quality_issue'
  | 'changed_mind'
  | 'defective'
  | 'other';

export type ReturnStatus =
  | 'requested'
  | 'approved'
  | 'picked_up'
  | 'received'
  | 'qc_passed'
  | 'qc_failed'
  | 'refunded'
  | 'rejected'
  | 'cancelled'
  | 'exchange_pending';

export interface SavedAddress {
  id: string;
  fullName: string;
  phone: string;
  email?: string | null;
  line1: string;
  line2?: string | null;
  landmark?: string | null;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  type?: string | null;
  isDefault: boolean;
}

export interface CustomerPreferences {
  notificationEmail: boolean;
  notificationSms: boolean;
  notificationPush: boolean;
  language: string;
  marketingEmail?: boolean;
  /** Consent for promotional push notifications (transactional pushes are unaffected). */
  marketingPush?: boolean;
  currency?: string;
  theme?: string;
  accessibility?: Record<string, unknown>;
  favoriteCategoryIds?: string[];
  favoriteBrandIds?: string[];
  notificationLowStock?: boolean;
  notificationPriceDrop?: boolean;
  notificationBackInStock?: boolean;
}

export interface LoyaltyBalance {
  balance: number;
  lifetimeEarned: number;
  tier: string;
}

export interface LoyaltyTransaction {
  id: string;
  points: number;
  type: string;
  description: string | null;
  createdAt: string;
}

export interface AccountDashboard {
  profile: {
    id: string;
    firstName: string | null;
    lastName: string | null;
    email: string | null;
    avatarUrl: string | null;
  };
  stats: {
    orderCount: number;
    pendingOrders: number;
    wishlistCount: number;
    unreadNotifications: number;
    loyaltyPoints: number;
    loyaltyTier: string;
    returnCount: number;
  };
  recentOrders: Array<{
    id: string;
    orderNumber: string;
    status: string;
    totalAmount: string;
    createdAt: string;
    items?: Array<{ productName: string; imageUrl: string | null; productSlug: string | null; quantity: number }>;
  }>;
  recentNotifications: Array<{
    id: string;
    title: string;
    message: string;
    isRead: boolean;
    createdAt: string;
    linkUrl: string | null;
  }>;
  accountCompletion: number;
}

export interface ReturnItemInput {
  orderItemId: string;
  quantity: number;
  reason?: string;
}

export interface CreateReturnInput {
  orderId: string;
  reason: ReturnReason;
  notes?: string;
  items: ReturnItemInput[];
  imageUrls?: string[];
  /** Phase 9.3 — exchange-ready; defaults to `return`. */
  returnType?: 'return' | 'exchange';
}

export interface ReturnSummary {
  id: string;
  orderId: string;
  orderNumber: string;
  status: ReturnStatus;
  reason: string;
  createdAt: string;
  refundAmount?: string | null;
}

export interface ReturnDetail extends ReturnSummary {
  notes: string | null;
  returnNumber?: string | null;
  returnType?: 'return' | 'exchange';
  warehouseId?: string | null;
  qcNotes?: string | null;
  items: Array<{
    id: string;
    orderItemId: string;
    productName: string;
    quantity: number;
    reason: string | null;
    qcDisposition?: string | null;
    qcNotes?: string | null;
    restocked?: boolean;
    unitPrice?: string;
    variantSku?: string | null;
  }>;
  refund: {
    id: string;
    amount: string;
    status: string;
    processedAt: string | null;
    refundNumber?: string | null;
    refundMethod?: string;
  } | null;
  creditNote?: {
    id: string;
    creditNoteNumber: string;
    amount: string;
    pdfUrl: string | null;
  } | null;
  exchanges?: Array<{
    id: string;
    originalVariantId: string;
    replacementVariantId: string;
    quantity: number;
    status: string;
    notes: string | null;
  }>;
  statusHistory?: ReturnStatusEvent[];
  allowedTransitions?: ReturnStatus[];
}

export interface RefundSummary {
  id: string;
  orderId: string;
  orderNumber: string;
  amount: string;
  status: string;
  reason: string | null;
  processedAt: string | null;
  createdAt: string;
}

export interface RefundDetail extends RefundSummary {
  timeline: Array<{
    status: string;
    at: string;
    note?: string | null;
  }>;
}

export interface ReturnStatusEvent {
  status: ReturnStatus;
  at: string;
  note?: string | null;
}

export interface ReturnEligibility {
  eligible: boolean;
  orderId: string;
  orderNumber: string;
  returnWindowDays: number;
  daysSinceDelivery: number | null;
  reason?: string;
  items: Array<{
    orderItemId: string;
    productName: string;
    maxQuantity: number;
    alreadyReturned: number;
  }>;
}

export interface CancelOrderInput {
  reason?: string;
}

export interface CustomerOrderDetail {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  paymentMethod: string | null;
  totalAmount: string;
  subtotal: string;
  discountAmount: string;
  shippingAmount: string;
  /** COD handling fee charged on this order ("0.00" for prepaid). */
  codFee?: string;
  taxAmount: string;
  createdAt: string;
  updatedAt: string;
  items: Array<{
    id: string;
    productName: string;
    variantSku: string;
    variantAttributes: Record<string, string>;
    quantity: number;
    unitPrice: string;
    totalPrice: string;
    imageUrl?: string | null;
  }>;
  shippingAddress: Record<string, unknown>;
  billingAddress: Record<string, unknown>;
  statusHistory: OrderStatusEvent[];
  shipment: ShipmentInfo | null;
  canCancel: boolean;
  canReturn: boolean;
  invoiceUrl: string | null;
}

export { type OrderStatusEvent, type ShipmentInfo } from './commerce';

const returnReasonValues = [
  'damaged',
  'wrong_product',
  'missing_item',
  'quality_issue',
  'changed_mind',
  'defective',
  'other',
] as const;

export const returnItemInputSchema = z.object({
  orderItemId: z.string().uuid(),
  quantity: z.number().int().min(1),
  reason: z.string().optional(),
});

export const createReturnSchema = z.object({
  orderId: z.string().uuid(),
  reason: z.enum(returnReasonValues),
  notes: z.string().max(2000).optional(),
  items: z.array(returnItemInputSchema).min(1),
  imageUrls: z.array(z.string().url()).max(5).optional(),
});

export const cancelOrderSchema = z.object({
  reason: z.string().max(500).optional(),
});

export const updatePreferencesSchema = z.object({
  notificationEmail: z.boolean().optional(),
  notificationSms: z.boolean().optional(),
  notificationPush: z.boolean().optional(),
  language: z.string().min(2).max(10).optional(),
  marketingEmail: z.boolean().optional(),
});

export type CreateReturnSchema = z.infer<typeof createReturnSchema>;
export type CancelOrderSchema = z.infer<typeof cancelOrderSchema>;
export type UpdatePreferencesSchema = z.infer<typeof updatePreferencesSchema>;
