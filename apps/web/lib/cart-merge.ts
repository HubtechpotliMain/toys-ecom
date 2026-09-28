import { cartApi } from '@/lib/api';
import { clientAuth } from '@/lib/auth-client';
import type { Cart } from '@repo/types';

/**
 * mergeGuestCart — triggered once after the auth session is confirmed.
 *
 * Idempotent: the server deletes the guest cart after the first successful
 * merge, so subsequent calls become a no-op.
 */
export async function mergeGuestCart(guestId: string): Promise<Cart | null> {
  if (!guestId) return null;

  try {
    // The proxy forwards the HttpOnly access-token cookie automatically.
    // The second argument matches the `token` param in cartApi.merge.
    const res = await cartApi.merge(guestId, '');
    return res.data ?? null;
  } catch (err) {
    if (err && typeof err === 'object' && 'status' in err && (err as { status: number }).status === 401) return null;
    console.error('[cart-merge] failed to merge guest cart:', err);
    return null;
  }
}
