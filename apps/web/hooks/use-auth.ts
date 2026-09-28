'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { authApi } from '@/lib/api';
import { clientAuth } from '@/lib/auth-client';
import { queryKeys } from '@/lib/query-keys';
import { useEffect, useState, useCallback, useRef } from 'react';
import { mergeGuestCart } from '@/lib/cart-merge';

const AUTH_STATE_EVENT = 'kj-auth-state-change';

export function useAuth() {
  const queryClient = useQueryClient();
  const [hasHydrated, setHasHydrated] = useState(false);
  const [hasSessionHint, setHasSessionHint] = useState(false);
  const mergeAttemptedRef = useRef(false);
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

  // Trigger merge exactly once per user session: when we first learn the user's
  // ID and they were previously a guest (had a guestId cookie).
  useEffect(() => {
    if (!userId || !isAuthenticated) return;
    if (mergeAttemptedRef.current) return;
    // Re-run if user ID actually changed (edge case: rapid account switch).
    if (currentUserIdRef.current === userId) return;
    currentUserIdRef.current = userId;

    mergeAttemptedRef.current = true;
    const guestId = clientAuth.getGuestId();
    if (!guestId) return;

    // Defer so session cookies are definitely written before the call.
    const timer = setTimeout(() => {
      mergeGuestCart(guestId).then((mergedCart) => {
        if (mergedCart) {
          queryClient.invalidateQueries({ queryKey: queryKeys.cart });
        }
      }).catch(() => {
        // Non-fatal: cart query refetches on its own schedule.
      });
    }, 0);

    return () => clearTimeout(timer);
  }, [userId, isAuthenticated, queryClient]);

  // Reset merge gate when the user logs out.
  useEffect(() => {
    if (!isAuthenticated && hasHydrated) {
      mergeAttemptedRef.current = false;
      currentUserIdRef.current = null;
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
