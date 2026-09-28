'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { authApi } from '@/lib/api';
import { clientAuth } from '@/lib/auth-client';
import { queryKeys } from '@/lib/query-keys';
import { useEffect, useState, useCallback, useRef } from 'react';
import { mergeGuestCartOnce, resetCartMergeState } from '@/lib/cart-merge';

const AUTH_STATE_EVENT = 'kj-auth-state-change';

export function useAuth() {
  const queryClient = useQueryClient();
  const [hasHydrated, setHasHydrated] = useState(false);
  const [hasSessionHint, setHasSessionHint] = useState(false);
  const currentUserIdRef = useRef<string | null>(null);

  const refreshSessionHint = useCallback(() => {
    setHasSessionHint(clientAuth.hasSessionHint());
  }, []);

  useEffect(() => {
    setHasHydrated(true);
    setHasSessionHint(clientAuth.hasSessionHint());

    const onAuthChange = () => refreshSessionHint();
    window.addEventListener(AUTH_STATE_EVENT, onAuthChange);
    return () => window.removeEventListener(AUTH_STATE_EVENT, onAuthChange);
  }, [refreshSessionHint]);

  const query = useQuery({
    queryKey: queryKeys.me,
    enabled: hasHydrated && hasSessionHint,
    queryFn: async () => {
      try {
        const res = await authApi.me('');
        return res.data ?? null;
      } catch (err: any) {
        if (err.status === 401 || err.status === 403) {
          return null;
        }
        throw err;
      }
    },
    retry: false,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const isAuthenticated = hasHydrated && (hasSessionHint || !!query.data);
  const userId = query.data?.id ?? null;

  // The storefront's single cart-merge trigger: the moment we know who the user
  // is, adopt this browser's guest cart.
  //
  // The gate lives in lib/cart-merge.ts, not in a ref here. This hook is
  // instantiated by 19 components, so a per-hook ref gated nothing — every
  // mounted consumer fired its own merge on the same sign-in.
  //
  // It runs off `userId` (from the confirmed /me response) rather than off the
  // verify call, so it cannot start before the session is real. Merge failure is
  // deliberately not surfaced as an auth failure — see cart-merge.ts.
  useEffect(() => {
    if (!userId || !isAuthenticated) return;
    if (currentUserIdRef.current === userId) return;
    currentUserIdRef.current = userId;

    let cancelled = false;
    mergeGuestCartOnce(userId).then((outcome) => {
      if (cancelled) return;
      // Only the merged case changed server state worth re-reading.
      if (outcome.status === 'merged') {
        queryClient.invalidateQueries({ queryKey: queryKeys.cart });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [userId, isAuthenticated, queryClient]);

  // Reset the merge gate when the user signs out, so the next account in this
  // tab adopts its own guest cart.
  useEffect(() => {
    if (!isAuthenticated && hasHydrated) {
      currentUserIdRef.current = null;
      resetCartMergeState();
    }
  }, [isAuthenticated, hasHydrated]);

  return {
    user: query.data ?? null,
    isLoading: !hasHydrated || query.isLoading,
    isAuthenticated,
    hasHydrated,
    token: hasHydrated && (hasSessionHint || query.data) ? 'http-only-cookie' : null,
    /** Imperative refresh — re-reads the session hint cookie and refetches /me. */
    refresh: refreshSessionHint,
  };
}
