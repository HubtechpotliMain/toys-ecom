'use client';

import { useQuery } from '@tanstack/react-query';
import { authApi } from '@/lib/api';
import { useAuthStore } from '@/lib/auth-store';
import { queryKeys } from '@/lib/query-keys';

export function useAuth() {
  const token = useAuthStore((state) => state.accessToken);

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
    isLoading: query.isLoading,
    isAuthenticated: !!query.data,
    token,
  };
}
