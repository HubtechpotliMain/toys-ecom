'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { WishlistItem } from '@repo/types';
import { wishlistApi } from '@/lib/api';
import { clientAuth } from '@/lib/auth-client';
import { queryKeys } from '@/lib/query-keys';
import { useWishlistStore, type GuestWishlistItem } from '@/stores/wishlist-store';
import { useAuth } from '@/hooks/use-auth';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Server-side wishlist for auth + guest (X-Guest-Id); local store is fallback only */
export function useWishlist() {
  const queryClient = useQueryClient();
  const { token, isAuthenticated } = useAuth();
  const guestStore = useWishlistStore();
  const guestId = clientAuth.getGuestId();

  const query = useQuery({
    queryKey: [...queryKeys.wishlist, token ?? guestId],
    queryFn: async () => {
      try {
        const res = await wishlistApi.getWishlist(token, guestId);
        return res.data ?? [];
      } catch {
        return isAuthenticated ? [] : guestStore.toWishlistItems();
      }
    },
    enabled: Boolean(token || guestId),
  });

  const toggleMutation = useMutation({
    mutationFn: async (input: GuestWishlistItem & { wishlistItemId?: string }) => {
      if (!UUID_RE.test(input.variantId)) {
        if (guestStore.isGuestWishlisted(input.variantId)) {
          guestStore.removeGuestItem(input.variantId);
          return guestStore.toWishlistItems();
        }
        guestStore.addGuestItem(input);
        return guestStore.toWishlistItems();
      }

      const items = query.data ?? [];
      const existing = items.find((w) => w.variantId === input.variantId);
      if (existing) {
        const res = await wishlistApi.removeItem(existing.id, token, guestId);
        return res.data ?? [];
      }
      const res = await wishlistApi.addItem(input.variantId, token, guestId);
      return res.data ?? [];
    },
    onSuccess: (data) => {
      queryClient.setQueryData([...queryKeys.wishlist, token ?? guestId], data);
    },
  });

  const removeMutation = useMutation({
    mutationFn: async (item: WishlistItem) => {
      if (item.id.startsWith('guest-')) {
        guestStore.removeGuestItem(item.variantId);
        return guestStore.toWishlistItems();
      }
      const res = await wishlistApi.removeItem(item.id, token, guestId);
      return res.data ?? [];
    },
    onSuccess: (data) =>
      queryClient.setQueryData([...queryKeys.wishlist, token ?? guestId], data),
  });

  const moveToCartMutation = useMutation({
    mutationFn: async (itemId: string) => {
      const res = await wishlistApi.moveToCart(itemId, token, guestId);
      return res.data ?? [];
    },
    onSuccess: (data) =>
      queryClient.setQueryData([...queryKeys.wishlist, token ?? guestId], data),
  });

  const items = query.data ?? [];

  return {
    items,
    count: items.length,
    isLoading: query.isLoading,
    isWishlisted: (variantId: string) =>
      items.some((w) => w.variantId === variantId) || guestStore.isGuestWishlisted(variantId),
    toggle: toggleMutation.mutateAsync,
    remove: removeMutation.mutateAsync,
    moveToCart: moveToCartMutation.mutateAsync,
    isToggling: toggleMutation.isPending,
  };
}
