import { cartApi } from '@/lib/api';
import { clientAuth } from '@/lib/auth-client';
import type { CartMergeResult } from '@repo/types';

/**
 * Guest → authenticated cart merge, client side.
 *
 * This module is the *only* place the storefront calls `POST /cart/merge`.
 * There used to be three: `useAuth`, `LoginForm` (via commerce-merge) and an
 * inline `fetch('/api/cart/merge')` in CheckoutAuthInline — the last of which
 * 404'd, because `/api/cart/merge` is not a route in this app. Browser calls go
 * through the Next proxy at `/api/proxy/*` (see lib/api-client.ts), which is
 * what `cartApi.merge` uses.
 *
 * Deduplication is module-level, not per-component, and that matters: 19
 * components call `useAuth()`, each previously carrying its own
 * `mergeAttemptedRef`, so a single sign-in fired up to 19 concurrent merges.
 * The server is now idempotent under concurrency too (it row-locks the guest
 * cart), but firing one request is the correct client behaviour regardless.
 */

/** Resolves to the same promise for concurrent callers; cleared once settled. */
let inFlight: Promise<CartMergeOutcome> | null = null;
/** Users this tab has already merged for — a replay would be a wasted round trip. */
const completedFor = new Set<string>();

export type CartMergeOutcome =
  | { status: 'merged'; cart: CartMergeResult }
  | { status: 'skipped'; reason: 'no-guest-cart' | 'already-merged' }
  | { status: 'failed'; error: unknown };

/**
 * Merge this browser's guest cart into `userId`'s cart.
 *
 * Never throws. Cart merge sits behind its own failure boundary: authentication
 * has already succeeded by the time this runs, and a failure here must leave the
 * user signed in with their server cart untouched. Callers decide whether to
 * surface anything; the session is never affected either way.
 */
export async function mergeGuestCartOnce(userId: string): Promise<CartMergeOutcome> {
  if (completedFor.has(userId)) return { status: 'skipped', reason: 'already-merged' };
  if (inFlight) return inFlight;

  const guestId = clientAuth.getGuestId();
  if (!guestId) {
    completedFor.add(userId);
    return { status: 'skipped', reason: 'no-guest-cart' };
  }

  inFlight = run(userId, guestId).finally(() => {
    inFlight = null;
  });
  return inFlight;
}

async function run(userId: string, guestId: string): Promise<CartMergeOutcome> {
  try {
    // The proxy attaches the HttpOnly access-token cookie and the trusted
    // X-Guest-Id header, so no token is passed from component code.
    const res = await cartApi.merge(guestId, '');
    completedFor.add(userId);
    return { status: 'merged', cart: res.data as CartMergeResult };
  } catch (err) {
    // A 401 means the session was not established after all — leave the guest
    // cart intact so nothing is lost, and let a later sign-in retry.
    const status = err && typeof err === 'object' && 'status' in err ? (err as { status: number }).status : 0;
    if (status === 401) return { status: 'failed', error: err };

    console.error('[cart-merge] CART_MERGE_FAILED', status || 'network');
    return { status: 'failed', error: err };
  }
}

/** Called on sign-out so the next user in this tab merges their own guest cart. */
export function resetCartMergeState(): void {
  completedFor.clear();
  inFlight = null;
}
