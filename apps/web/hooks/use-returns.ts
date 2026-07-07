'use client';

import { useAuth } from '@/hooks/use-auth';
import { returnsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import type { CreateReturnInput } from '@repo/types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export function useReturns(params?: { page?: number; limit?: number }) {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: queryKeys.returns(params),
    queryFn: async () => {
      const res = await returnsApi.list(token!, params);
      return res.data ?? [];
    },
    enabled: isAuthenticated && !!token,
  });
}

export function useReturn(id: string) {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: queryKeys.return(id),
    queryFn: async () => {
      const res = await returnsApi.get(id, token!);
      return res.data;
    },
    enabled: isAuthenticated && !!token && !!id,
  });
}

export function useReturnEligibility(orderId: string | undefined) {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['return-eligibility', orderId],
    queryFn: async () => {
      const res = await returnsApi.eligibility(orderId!, token!);
      return res.data;
    },
    enabled: isAuthenticated && !!token && !!orderId,
  });
}

export function useCreateReturn() {
  const { token } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateReturnInput) => returnsApi.create(input, token!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['returns'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
    },
  });
}

export function useCancelReturn() {
  const { token } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => returnsApi.cancel(id, token!),
    onSuccess: (_d, id) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.return(id) });
      queryClient.invalidateQueries({ queryKey: ['returns'] });
    },
  });
}
