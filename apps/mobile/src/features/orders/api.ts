import type { OrderSummary, PaymentSessionResponse, PaymentVerifyResponse } from '@repo/types';
import { api } from '@/core/api/client';
import type { CheckoutOrderStatus, OrderDetailEntity, Paged } from '@/core/api/types';

export const ordersApi = {
  list: (page: number, status?: string, signal?: AbortSignal) =>
    api.requestWithMeta<OrderSummary[]>('/orders', { params: { page, limit: 15, status, sort: 'newest' }, signal }) as Promise<Paged<OrderSummary>>,
  detail: (id: string, signal?: AbortSignal) => api.get<OrderDetailEntity>(`/orders/${id}`, { signal }),
  cancel: (id: string, reason?: string) => api.post<OrderDetailEntity>(`/orders/${id}/cancel`, reason ? { reason } : {}),
  reorder: (id: string) => api.post<unknown>(`/orders/${id}/reorder`),
  invoicePdf: (id: string) => api.get<ArrayBuffer>(`/orders/${id}/invoice`, { raw: true, timeoutMs: 20_000 }),
  track: (orderNumber: string, phone: string) => api.post<unknown>('/orders/track', { orderNumber, phone }, { anonymous: true }),
  /** Guest-safe status poll used while a payment settles. */
  checkoutStatus: (id: string, guestPhone?: string, signal?: AbortSignal) =>
    api.get<CheckoutOrderStatus>(`/checkout/orders/${id}/status`, { params: { guestPhone }, signal, timeoutMs: 8_000 }),
};

export const paymentsApi = {
  createSession: (orderId: string, guestPhone?: string) =>
    api.post<PaymentSessionResponse>(`/payments/session/${orderId}`, guestPhone ? { guestPhone } : {}, { retry: 'never' }),
  verify: (orderId: string, guestPhone?: string, signal?: AbortSignal) =>
    api.get<PaymentVerifyResponse>(`/payments/verify/${orderId}`, { params: { guestPhone }, signal, retry: 'never', timeoutMs: 20_000 }),
};

export const returnsApi = {
  eligibility: (orderId: string) => api.get<{ eligible: boolean; reason?: string; items?: unknown[] }>(`/returns/eligibility/${orderId}`),
  list: (page: number) => api.requestWithMeta<unknown[]>('/returns', { params: { page, limit: 20 } }),
  create: (input: Record<string, unknown>) => api.post<unknown>('/returns', input),
};
