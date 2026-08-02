'use client';

import { useAuth } from '@/hooks/use-auth';
import { reviewsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export function useProductReviews(productId: string, params?: Record<string, unknown>) {
  const { token } = useAuth();
  return useQuery({
    queryKey: queryKeys.reviews(productId, params),
    queryFn: async () => {
      const res = await reviewsApi.list(productId, params as never, token ?? undefined);
      const items = Array.isArray(res.data) ? res.data : [];
      return {
        data: items,
        meta: res.meta ?? { page: 1, limit: items.length, total: items.length, hasMore: false },
      };
    },
    enabled: !!productId,
  });
}

export function useMyReviews() {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: queryKeys.myReviews,
    queryFn: async () => {
      const res = await reviewsApi.mine(token!);
      return res.data ?? [];
    },
    enabled: isAuthenticated && !!token,
  });
}

export function useCreateReview(productId: string) {
  const { token } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: Parameters<typeof reviewsApi.create>[0]) => reviewsApi.create(data, token!),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['reviews', productId] }),
  });
}

export function useReviewVote() {
  const { token } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, helpful }: { id: string; helpful: boolean }) => reviewsApi.vote(id, helpful, token!),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['reviews'] }),
  });
}
