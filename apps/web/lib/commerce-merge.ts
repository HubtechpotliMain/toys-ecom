import { cartApi, wishlistApi } from '@/lib/api';
import { clientAuth } from '@/lib/auth-client';
import { useWishlistStore } from '@/stores/wishlist-store';

export async function mergeCommerceOnLogin(token: string) {
  const guestId = clientAuth.getGuestId();
  const { guestItems, clearGuest } = useWishlistStore.getState();

  const tasks: Promise<unknown>[] = [];
  if (guestId) {
    tasks.push(cartApi.merge(guestId, token));
    tasks.push(
      wishlistApi.merge(
        guestItems.map((g) => g.variantId),
        token,
        guestId,
      ),
    );
  } else if (guestItems.length) {
    tasks.push(wishlistApi.merge(guestItems.map((g) => g.variantId), token));
  }
  clearGuest();

  await Promise.allSettled(tasks);
}
