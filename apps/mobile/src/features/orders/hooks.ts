import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { qk } from '@/core/api/query-keys';
import { STALE } from '@/core/api/query-client';
import { errorMessage } from '@/core/api/errors';
import { toast } from '@/core/ui';
import { flattenPages } from '@/features/catalog/hooks';
import { useAuthStore } from '@/features/auth/store';
import { ordersApi } from './api';

export function useOrders(status?: string) {
  const auth = useAuthStore((s) => s.status);
  const query = useInfiniteQuery({
    queryKey: qk.orders.list({ status: status ?? 'all' }),
    queryFn: ({ pageParam, signal }) => ordersApi.list(pageParam, status, signal),
    initialPageParam: 1,
    getNextPageParam: (last) => {
      const m = last.meta;
      if (!m) return undefined;
      const page = m.page ?? 1;
      const limit = m.limit ?? 15;
      if (typeof m.total === 'number') return page * limit < m.total ? page + 1 : undefined;
      return m.hasMore ? page + 1 : undefined;
    },
    staleTime: STALE.short,
    enabled: auth === 'authenticated',
  });
  const orders = useMemo(() => flattenPages(query.data), [query.data]);
  return { ...query, orders };
}

/** Polls every 5s while the order is still settling payment (webhook delay). */
export function useOrder(id: string) {
  const auth = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.orders.detail(id),
    queryFn: ({ signal }) => ordersApi.detail(id, signal),
    staleTime: STALE.short,
    enabled: Boolean(id) && auth === 'authenticated',
    refetchInterval: (q) => (q.state.data?.status === 'pending' && q.state.data.paymentStatus === 'pending' ? 5_000 : false),
  });
}

export function useCancelOrder(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (reason?: string) => ordersApi.cancel(id, reason),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.orders.all });
      toast.success('Order cancelled');
    },
    onError: (err) => toast.error(errorMessage(err, "This order can't be cancelled.")),
  });
}

export function useReorder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => ordersApi.reorder(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.cart.all });
      toast.success('Items added to your cart');
    },
    onError: (err) => toast.error(errorMessage(err, 'Some items are no longer available.')),
  });
}
