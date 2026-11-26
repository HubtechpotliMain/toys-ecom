'use client';

import { useQuery, useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { WishlistItem } from '@repo/types';
import { wishlistApi } from '@/lib/api';
import { clientAuth } from '@/lib/auth-client';
import { queryKeys } from '@/lib/query-keys';
import { useWishlistStore, type GuestWishlistItem } from '@/stores/wishlist-store';
import { useAuth } from '@/hooks/use-auth';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Who the wishlist belongs to, as the API calls and the query key need it. */
export interface WishlistIdentity {
  /** `'http-only-cookie'` for a signed-in browser (the session travels in cookies), otherwise null. */
  token: string | null;
  guestId: string | null;
}

export const wishlistQueryKey = (who: WishlistIdentity) => [...queryKeys.wishlist, who.token ?? who.guestId] as const;

/** The saved wishlist; when it cannot be read, a guest still sees what this browser remembers. */
export async function loadWishlist(who: WishlistIdentity, signedIn: boolean): Promise<WishlistItem[]> {
  try {
    const res = await wishlistApi.getWishlist(who.token, who.guestId);
    return res.data ?? [];
  } catch {
    return signedIn ? [] : useWishlistStore.getState().toWishlistItems();
  }
}

/**
 * Add the item to the wishlist, or take it out if it is there. The ONE
 * implementation: `useWishlist().toggle` and the heart on a product card
 * (`useWishlistItem`) both run this.
 */
export async function toggleWishlistItem(
  queryClient: QueryClient,
  who: WishlistIdentity,
  input: GuestWishlistItem & { wishlistItemId?: string },
): Promise<WishlistItem[]> {
  const guestStore = useWishlistStore.getState();
  let data: WishlistItem[];
  if (!UUID_RE.test(input.variantId)) {
    if (guestStore.isGuestWishlisted(input.variantId)) guestStore.removeGuestItem(input.variantId);
    else guestStore.addGuestItem(input);
    data = useWishlistStore.getState().toWishlistItems();
  } else {
    const items = queryClient.getQueryData<WishlistItem[]>(wishlistQueryKey(who)) ?? [];
    const existing = items.find((w) => w.variantId === input.variantId);
    const res = existing
      ? await wishlistApi.removeItem(existing.id, who.token, who.guestId)
      : await wishlistApi.addItem(input.variantId, who.token, who.guestId);
    data = res.data ?? [];
  }
  queryClient.setQueryData(wishlistQueryKey(who), data);
  return data;
}

/** Server-side wishlist for auth + guest (X-Guest-Id); local store is fallback only */
export function useWishlist() {
  const queryClient = useQueryClient();
  const { token, isAuthenticated } = useAuth();
  const guestStore = useWishlistStore();
  const guestId = clientAuth.getGuestId();

  const query = useQuery({
    queryKey: wishlistQueryKey({ token, guestId }),
    queryFn: () => loadWishlist({ token, guestId }, isAuthenticated),
    enabled: Boolean(token || guestId),
  });

  const toggleMutation = useMutation({
    mutationFn: (input: GuestWishlistItem & { wishlistItemId?: string }) =>
      toggleWishlistItem(queryClient, { token, guestId }, input),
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
