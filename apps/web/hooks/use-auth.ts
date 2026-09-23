'use client';

import { useQuery } from '@tanstack/react-query';
import { authApi } from '@/lib/api';
import { clientAuth } from '@/lib/auth-client';
import { queryKeys } from '@/lib/query-keys';
import { useEffect, useState, useCallback } from 'react';

const AUTH_STATE_EVENT = 'kj-auth-state-change';

export function useAuth() {
  const [hasHydrated, setHasHydrated] = useState(false);
  const [hasSessionHint, setHasSessionHint] = useState(false);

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

  return {
    user: query.data ?? null,
    isLoading: !hasHydrated || query.isLoading,
    isAuthenticated: hasHydrated && (hasSessionHint || !!query.data),
    hasHydrated,
    token: hasHydrated && (hasSessionHint || query.data) ? 'http-only-cookie' : null,
    /** Imperative refresh — re-reads the session hint cookie and refetches /me. */
    refresh: refreshSessionHint,
  };
}
