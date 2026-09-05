import type { Cart } from '@repo/types';
import { api } from '@/core/api/client';

export interface CartPreviewParams {
  couponCode?: string;
  pincode?: string;
  giftWrap?: boolean;
  buyNowVariantId?: string;
  buyNowQuantity?: number;
}

/** Server-authoritative cart. Every write returns the full recalculated cart. */
export const cartApi = {
  get: (signal?: AbortSignal) => api.get<Cart>('/cart', { signal }),
  preview: (params: CartPreviewParams, signal?: AbortSignal) =>
    api.get<Cart>('/cart/preview', {
      params: { couponCode: params.couponCode, pincode: params.pincode, giftWrap: params.giftWrap ? 'true' : undefined, buyNowVariantId: params.buyNowVariantId, buyNowQuantity: params.buyNowQuantity },
      signal,
    }),
  addItem: (variantId: string, quantity: number) => api.post<Cart>('/cart/items', { variantId, quantity }),
  updateItem: (itemId: string, quantity: number) => api.patch<Cart>(`/cart/items/${itemId}`, { quantity }),
  removeItem: (itemId: string) => api.delete<Cart>(`/cart/items/${itemId}`),
  saveForLater: (itemId: string) => api.post<Cart>(`/cart/items/${itemId}/save`),
  restoreSaved: (savedId: string) => api.post<Cart>(`/cart/saved/${savedId}/restore`),
  removeSaved: (savedId: string) => api.delete<Cart>(`/cart/saved/${savedId}`),
  applyCoupon: (code: string) => api.post<Cart>('/cart/coupon', { code }),
  removeCoupon: () => api.delete<Cart>('/cart/coupon'),
  updateMeta: (meta: { giftMessage?: string; specialInstructions?: string; giftWrap?: boolean }) => api.patch<Cart>('/cart/meta', meta),
  merge: (guestId: string) => api.post<Cart>('/cart/merge', { guestId }, { timeoutMs: 8_000 }),
};
