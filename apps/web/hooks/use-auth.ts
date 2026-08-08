'use client';

import { useQuery } from '@tanstack/react-query';
import { authApi } from '@/lib/api';
import { useAuthStore } from '@/lib/auth-store';
import { queryKeys } from '@/lib/query-keys';

export function useAuth() {
  const token = useAuthStore((state) => state.accessToken);
  const hasHydrated = useAuthStore((state) => state.hasHydrated);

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
    // True while the boot-time session restore hasn't settled yet, or while
    // we're actively confirming a restored token against /users/me.
    isLoading: !hasHydrated || (!!token && query.isLoading),
    isAuthenticated: !!query.data,
    hasHydrated,
    token,
  };
}
