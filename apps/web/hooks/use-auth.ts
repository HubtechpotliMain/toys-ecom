'use client';

import { useQuery } from '@tanstack/react-query';
import { authApi } from '@/lib/api';
import { clientAuth } from '@/lib/auth-client';
import { queryKeys } from '@/lib/query-keys';
import { useEffect, useState } from 'react';

export function useAuth() {
  const [token, setToken] = useState<string | null>(null);
  const [hasHydrated, setHasHydrated] = useState(false);

  useEffect(() => {
    setToken(clientAuth.getAccessToken());
    setHasHydrated(true);
  }, []);

  const query = useQuery({
    queryKey: queryKeys.me,
    queryFn: async () => {
      if (!token) return null;
      const res = await authApi.me(token);
      return res.data;
    },
    enabled: !!token,
    retry: false,
  });

  return {
    user: query.data ?? null,
    isLoading: !hasHydrated || (!!token && query.isLoading),
    isAuthenticated: !!query.data,
    hasHydrated,
    token,
  };
}
