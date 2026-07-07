'use client';

import { useAuth } from '@/hooks/use-auth';
import { loyaltyApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { useQuery } from '@tanstack/react-query';

export function useLoyaltyBalance() {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: queryKeys.loyalty,
    queryFn: async () => {
      const res = await loyaltyApi.balance(token!);
      return res.data;
    },
    enabled: isAuthenticated && !!token,
  });
}

export function useLoyaltyTransactions(page = 1) {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: queryKeys.loyaltyTransactions(page),
    queryFn: async () => {
      const res = await loyaltyApi.transactions(token!, { page });
      return res.data ?? [];
    },
    enabled: isAuthenticated && !!token,
  });
}
