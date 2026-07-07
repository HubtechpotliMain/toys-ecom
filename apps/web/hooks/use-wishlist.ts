'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { WishlistItem } from '@repo/types';
import { wishlistApi } from '@/lib/api';
import { clientAuth } from '@/lib/auth-client';
import { queryKeys } from '@/lib/query-keys';
import { useWishlistStore, type GuestWishlistItem } from '@/stores/wishlist-store';
import { useAuth } from '@/hooks/use-auth';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function useWishlist() {
  const queryClient = useQueryClient();
  const { token, isAuthenticated } = useAuth();
  const guestStore = useWishlistStore();

  const query = useQuery({
    queryKey: queryKeys.wishlist,
    queryFn: async () => {
      if (!token) return guestStore.toWishlistItems();
      const res = await wishlistApi.getWishlist(token);
      return res.data ?? [];
    },
    enabled: isAuthenticated ? !!token : true,
  });

  const toggleMutation = useMutation({
    mutationFn: async (input: GuestWishlistItem & { wishlistItemId?: string }) => {
      const canUseApi = token && UUID_RE.test(input.variantId);
      if (canUseApi) {
        const items = query.data ?? [];
        const existing = items.find((w) => w.variantId === input.variantId);
        if (existing) {
          const res = await wishlistApi.removeItem(existing.id, token);
          return res.data ?? [];
        }
        const res = await wishlistApi.addItem(input.variantId, token);
        return res.data ?? [];
      }
      if (guestStore.isGuestWishlisted(input.variantId)) {
        guestStore.removeGuestItem(input.variantId);
        return guestStore.toWishlistItems();
      }
      guestStore.addGuestItem(input);
      return guestStore.toWishlistItems();
    },
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.wishlist, data);
    },
  });

  const removeMutation = useMutation({
    mutationFn: async (item: WishlistItem) => {
      if (token && !item.id.startsWith('guest-')) {
        const res = await wishlistApi.removeItem(item.id, token);
        return res.data ?? [];
      }
      guestStore.removeGuestItem(item.variantId);
      return guestStore.toWishlistItems();
    },
    onSuccess: (data) => queryClient.setQueryData(queryKeys.wishlist, data),
  });

  const moveToCartMutation = useMutation({
    mutationFn: async (itemId: string) => {
      if (!token) throw new Error('Sign in to move to cart');
      const res = await wishlistApi.moveToCart(itemId, token);
      return res.data ?? [];
    },
    onSuccess: (data) => queryClient.setQueryData(queryKeys.wishlist, data),
  });

  const items = query.data ?? (isAuthenticated ? [] : guestStore.toWishlistItems());

  return {
    items,
    count: items.length,
    isLoading: query.isLoading,
    isWishlisted: (variantId: string) =>
      items.some((w) => w.variantId === variantId) || guestStore.isGuestWishlisted(variantId),
    toggle: toggleMutation.mutate,
    remove: removeMutation.mutate,
    moveToCart: moveToCartMutation.mutate,
    refetch: query.refetch,
  };
}
