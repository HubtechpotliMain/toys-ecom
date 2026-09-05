import type { Cart, WishlistItem } from '@repo/types';
import { api } from '@/core/api/client';

export const wishlistApi = {
  list: (signal?: AbortSignal) => api.get<WishlistItem[]>('/wishlist', { signal }),
  add: (variantId: string) => api.post<WishlistItem[]>('/wishlist/items', { variantId }),
  remove: (itemId: string) => api.delete<WishlistItem[]>(`/wishlist/items/${itemId}`),
  moveToCart: (itemId: string) => api.post<Cart | WishlistItem[]>(`/wishlist/items/${itemId}/move-to-cart`),
  clear: () => api.post<WishlistItem[]>('/wishlist/clear'),
  merge: (guestId: string) => api.post<WishlistItem[]>('/wishlist/merge', { guestId }, { timeoutMs: 8_000 }),
};
