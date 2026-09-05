import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { WishlistItem } from '@repo/types';
import { qk } from '@/core/api/query-keys';
import { STALE } from '@/core/api/query-client';
import { analytics } from '@/core/analytics/analytics';
import { errorMessage } from '@/core/api/errors';
import { toast } from '@/core/ui';
import { wishlistApi } from './api';
import { useAuthStore } from '@/features/auth/store';

export function useWishlist() {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.wishlist.all,
    queryFn: ({ signal }) => wishlistApi.list(signal),
    staleTime: STALE.short,
    enabled: status !== 'restoring',
  });
}

export function useWishlistVariantIds(): Set<string> {
  const { data } = useWishlist();
  return new Set((data ?? []).map((i) => i.variantId));
}

/**
 * Wishlist toggle IS optimistic (it is harmless if it fails and the UI must
 * feel instant); the server list replaces the cache when the call settles.
 */
export function useToggleWishlist() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ variantId, itemId }: { variantId: string; itemId?: string; productId?: string }) => {
      if (itemId) return { action: 'removed' as const, list: await wishlistApi.remove(itemId) };
      return { action: 'added' as const, list: await wishlistApi.add(variantId) };
    },
    onMutate: async ({ variantId, itemId }) => {
      await qc.cancelQueries({ queryKey: qk.wishlist.all });
      const previous = qc.getQueryData<WishlistItem[]>(qk.wishlist.all) ?? [];
      qc.setQueryData<WishlistItem[]>(
        qk.wishlist.all,
        itemId ? previous.filter((i) => i.id !== itemId) : [...previous, { id: `optimistic-${variantId}`, variantId, variantAttributes: {}, addedAt: new Date().toISOString(), priceAtAdd: null, offerBadge: null, lowStock: false, card: { id: '', slug: '', name: '', brand: null, thumbnailUrl: null, pricing: { sellingPrice: '0', mrp: null, compareAtPrice: null, currency: 'INR', discountPercent: null }, inStock: true, flags: { featured: false, trending: false, newArrival: false, bestSeller: false, recommended: false } as WishlistItem['card']['flags'], averageRating: null, reviewCount: 0 } }],
      );
      return { previous };
    },
    onError: (err, _vars, ctx) => {
      if (ctx) qc.setQueryData(qk.wishlist.all, ctx.previous);
      toast.error(errorMessage(err, "Couldn't update your wishlist."));
    },
    onSuccess: ({ action, list }, vars) => {
      qc.setQueryData(qk.wishlist.all, list);
      analytics.track(action === 'added' ? 'wishlist_add' : 'wishlist_remove', { variantId: vars.variantId, productId: vars.productId });
      toast.success(action === 'added' ? 'Saved to wishlist' : 'Removed from wishlist');
    },
  });
}

export function useMoveWishlistToCart() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId }: { itemId: string }) => wishlistApi.moveToCart(itemId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.wishlist.all });
      void qc.invalidateQueries({ queryKey: qk.cart.all });
      toast.success('Moved to cart');
    },
    onError: (err) => toast.error(errorMessage(err, "Couldn't move this item to your cart.")),
  });
}
