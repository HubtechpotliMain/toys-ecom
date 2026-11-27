'use client';

import { useAuth } from '@/hooks/use-auth';
import { trackingRefetchInterval } from '@/components/account/order-tracking';
import { orderApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export function useOrders(params?: {
  page?: number;
  limit?: number;
  status?: string;
  search?: string;
  sort?: 'newest' | 'oldest';
}) {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: [...queryKeys.orders, params],
    queryFn: async () => {
      const res = await orderApi.getOrders(token!, params);
      return {
        data: res.data ?? [],
        meta: (res as { meta?: { page: number; limit: number; total: number } }).meta ?? { page: 1, limit: 20, total: 0 }
      };
    },
    enabled: isAuthenticated && !!token,
  });
}

export function useOrder(id: string) {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: queryKeys.order(id),
    queryFn: async () => {
      const res = await orderApi.getOrder(id, token!);
      return res.data;
    },
    enabled: isAuthenticated && !!token && !!id,
    // Shipment updates must show within seconds: refetch on focus, and every
    // 60 s while the parcel is moving (stops once it is delivered).
    refetchOnWindowFocus: true,
    refetchInterval: (q) => trackingRefetchInterval(q.state.data?.tracking),
  });
}

export function useCancelOrder() {
  const { token } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, reason }: { orderId: string; reason?: string }) =>
      orderApi.cancelOrder(orderId, reason, token!),
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.order(vars.orderId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.orders });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
    },
  });
}

export function useReorder() {
  const { token } = useAuth();
  return useMutation({
    mutationFn: (orderId: string) => orderApi.reorder(orderId, token!),
  });
}
