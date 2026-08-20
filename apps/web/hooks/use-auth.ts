'use client';

import { useQuery } from '@tanstack/react-query';
import { authApi } from '@/lib/api';
import { clientAuth } from '@/lib/auth-client';
import { queryKeys } from '@/lib/query-keys';
import { useEffect, useState } from 'react';

export function useAuth() {
  const [hasHydrated, setHasHydrated] = useState(false);

  useEffect(() => {
    setHasHydrated(true);
  }, []);

  const query = useQuery({
    queryKey: queryKeys.me,
    queryFn: async () => {
      try {
        // Hit the BFF proxy; HttpOnly cookies are automatically attached
        // Note: authApi.me requires a token string in its TS signature, but the proxy ignores it.
        const res = await authApi.me('');
        return res.data;
      } catch (err: any) {
        if (err.status === 401 || err.status === 403) {
          return null; // Not authenticated
        }
        throw err;
      }
    },
    retry: false,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });

  return {
    user: query.data ?? null,
    isLoading: !hasHydrated || query.isLoading,
    isAuthenticated: !!query.data,
    hasHydrated,
    // Return a dummy string when authenticated so that all legacy hooks 
    // using `!!token` in their `enabled` condition still work. The actual 
    // token is handled by HttpOnly cookies in the BFF proxy.
    token: query.data ? 'http-only-cookie' : null,
  };
}
