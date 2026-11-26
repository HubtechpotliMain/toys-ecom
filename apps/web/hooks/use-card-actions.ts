'use client';

import { useCallback, useSyncExternalStore } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { WishlistItem } from '@repo/types';
import { clientAuth } from '@/lib/auth-client';
import { toggleCompareEntry } from '@/hooks/use-compare';
import { loadWishlist, toggleWishlistItem, wishlistQueryKey, type WishlistIdentity } from '@/hooks/use-wishlist';
import { useCompareStore, type CompareEntry } from '@/stores/compare-store';
import { useWishlistStore, type GuestWishlistItem } from '@/stores/wishlist-store';

/**
 * What ONE product card needs from the wishlist and the comparison: "is this
 * product in it?" and "toggle it".
 *
 * A listing renders hundreds of cards. Each used to call `useWishlist()` and
 * `useCompare()`, which subscribe to the whole wishlist, the whole comparison,
 * the signed-in user and three mutations, so tapping one heart re-rendered
 * every card on the page: measured at 1.9 s for 143 cards and 4-5 s for 311
 * on a mid-range phone (26 Nov 2026). Here a card subscribes to one boolean
 * and re-renders only when ITS answer changes. The toggling itself is the
 * same code the full hooks run (`toggleWishlistItem`, `toggleCompareEntry`).
 */

const AUTH_STATE_EVENT = 'kj-auth-state-change';
const SIGNED_IN = 'http-only-cookie';

function subscribeToAuth(onChange: () => void) {
  window.addEventListener(AUTH_STATE_EVENT, onChange);
  return () => window.removeEventListener(AUTH_STATE_EVENT, onChange);
}
/** `s:` signed in, `g:<id>` a guest, `` not known yet (server render). A string, so it is stable between renders. */
const identityNow = () => (clientAuth.hasSessionHint() ? 's:' : `g:${clientAuth.getGuestId() ?? ''}`);
const identityOnServer = () => '';

function toIdentity(key: string): WishlistIdentity {
  if (key === 's:') return { token: SIGNED_IN, guestId: clientAuth.getGuestId() };
  return { token: null, guestId: key.startsWith('g:') && key.length > 2 ? key.slice(2) : null };
}

export function useWishlistItem(variantId: string) {
  const queryClient = useQueryClient();
  const identityKey = useSyncExternalStore(subscribeToAuth, identityNow, identityOnServer);
  const who = toIdentity(identityKey);

  // The same cache entry `useWishlist()` fills (the header's heart count
  // fetches it on every page). `select` turns it into one boolean, so this
  // card is told only when that boolean flips. Never refetched from here: a
  // batch of 24 new cards must not mean 24 wishlist requests.
  const onServerList = useQuery({
    queryKey: wishlistQueryKey(who),
    queryFn: () => loadWishlist(who, who.token !== null),
    enabled: Boolean(who.token || who.guestId),
    select: (items: WishlistItem[]) => items.some((w) => w.variantId === variantId),
    staleTime: Infinity,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    notifyOnChangeProps: ['data'],
  }).data;
  const onGuestList = useWishlistStore((s) => s.guestItems.some((g) => g.variantId === variantId));

  const toggle = useCallback(
    (input: GuestWishlistItem) => toggleWishlistItem(queryClient, toIdentity(identityNow()), input),
    [queryClient],
  );

  return { wishlisted: Boolean(onServerList) || onGuestList, toggle };
}

export function useCompareItem(productId: string) {
  const compared = useCompareStore((s) => s.items.some((i) => i.productId === productId));
  const toggle = useCallback((entry: CompareEntry) => toggleCompareEntry(entry), []);
  return { compared, toggle };
}
