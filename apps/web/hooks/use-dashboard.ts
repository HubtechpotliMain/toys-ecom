'use client';

import { useAuth } from '@/hooks/use-auth';
import { accountApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { useQuery } from '@tanstack/react-query';

export function useDashboard() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: queryKeys.dashboard,
    queryFn: async () => {
      const res = await accountApi.getDashboard('');
      return res.data;
    },
    enabled: isAuthenticated,
  });
}
