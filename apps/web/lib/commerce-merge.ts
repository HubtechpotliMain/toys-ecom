import { wishlistApi } from '@/lib/api';
import { clientAuth } from '@/lib/auth-client';
import { useWishlistStore } from '@/stores/wishlist-store';

/**
 * Adopts the guest *wishlist* on sign-in.
 *
 * The cart is deliberately not merged here any more. It has a single owner —
 * the effect in `hooks/use-auth.ts`, via `lib/cart-merge.ts` — which fires once
 * the `/me` query confirms the session, for every sign-in surface (login page,
 * checkout, anywhere else). Calling it from here as well meant two merges raced
 * on the same guest cart on the login page alone.
 *
 * Never throws: a failed wishlist merge must not fail a sign-in.
 */
export async function mergeCommerceOnLogin(token: string) {
  const guestId = clientAuth.getGuestId();
  const { guestItems, clearGuest } = useWishlistStore.getState();
  if (guestItems.length === 0) return;

  const variantIds = guestItems.map((g) => g.variantId);
  const result = await Promise.allSettled([
    wishlistApi.merge(variantIds, token, guestId ?? undefined),
  ]);

  // Only drop the local copy once the server has it, so a failed merge does not
  // silently discard the shopper's saved items.
  if (result[0]?.status === 'fulfilled') clearGuest();
}
