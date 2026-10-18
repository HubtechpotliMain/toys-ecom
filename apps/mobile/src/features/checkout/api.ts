import type { CheckoutValidation, PincodeLookup } from '@repo/types';
import { api } from '@/core/api/client';
import type { AddressInput, OrderDetailEntity } from '@/core/api/types';

export interface CheckoutAddressPayload extends AddressInput {
  email?: string;
}

export interface ValidateInput {
  shippingAddress: CheckoutAddressPayload;
  billingAddress?: CheckoutAddressPayload;
  couponCode?: string;
  pincode?: string;
  giftWrap?: boolean;
  /** Prices the COD handling fee into the totals; part of the query key, so switching re-prices. */
  paymentMethod?: 'online' | 'cod';
  buyNowVariantId?: string;
  buyNowQuantity?: number;
}

export interface CreateOrderInput extends ValidateInput {
  idempotencyKey: string;
  notes?: string;
  guestPhone?: string;
  paymentMethod: 'online' | 'cod';
  giftMessage?: string;
}

/** Strips undefined keys: the API rejects unknown fields, and JSON.stringify drops undefined anyway. */
function clean<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}

export const checkoutApi = {
  validate: (input: ValidateInput, signal?: AbortSignal) => api.post<CheckoutValidation>('/checkout/validate', clean(input), { signal, retry: 'never' }),
  /**
   * Idempotent by `idempotencyKey`: the server returns the same order for a
   * repeated key, so a transport-level retry after a dropped connection can
   * never create a second order.
   */
  createOrder: (input: CreateOrderInput) => api.post<OrderDetailEntity>('/checkout/orders', clean(input), { retry: 'idempotent-key' }),
  confirmCod: (orderId: string, guestPhone?: string) => api.post<OrderDetailEntity>(`/checkout/orders/${orderId}/confirm-cod`, guestPhone ? { guestPhone } : {}, { retry: 'never' }),
  pincode: (pin: string, signal?: AbortSignal) => api.get<PincodeLookup>(`/checkout/pincode/${pin}`, { signal, anonymous: true }),
  couponValidate: (code: string, subtotal?: number) => api.post<{ valid: boolean; discount?: string; message?: string }>('/coupons/validate', clean({ code, subtotal }), { retry: 'never' }),
};
