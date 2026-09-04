'use client';

import { useQuery } from '@tanstack/react-query';
import { authApi } from '@/lib/api';
import { clientAuth } from '@/lib/auth-client';
import { queryKeys } from '@/lib/query-keys';
import { useEffect, useState } from 'react';

export function useAuth() {
  const [hasHydrated, setHasHydrated] = useState(false);
  const [hasSessionHint, setHasSessionHint] = useState(false);

  useEffect(() => {
    setHasHydrated(true);
    setHasSessionHint(clientAuth.hasSessionHint());
  }, []);

  const query = useQuery({
    queryKey: queryKeys.me,
    // Guests carry no session hint: asking the API would only produce a 401,
    // which is what every guest page view used to do.
    enabled: hasHydrated && hasSessionHint,
    queryFn: async () => {
      try {
        // Hit the BFF proxy; HttpOnly cookies are automatically attached.
        // The proxy ignores the token argument but the call still authenticates via cookie.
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
    isAuthenticated: hasHydrated && !!query.data,
    hasHydrated,
    // Return a dummy string only once auth has settled so the no-cookie state does not
    // masquerade as a valid authenticated session during the initial hydration race.
    token: hasHydrated && query.data ? 'http-only-cookie' : null,
  };
}
