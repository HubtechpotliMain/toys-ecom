'use client';

import { useAuth } from '@/hooks/use-auth';
import { notificationsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export function useNotifications(params?: { type?: string; search?: string }) {
  const { token, isAuthenticated } = useAuth();
  const queryClient = useQueryClient();

  const unreadQuery = useQuery({
    queryKey: queryKeys.notificationUnread,
    queryFn: async () => {
      const res = await notificationsApi.unreadCount(token!);
      return res.data?.unreadCount ?? 0;
    },
    enabled: isAuthenticated && !!token,
    refetchInterval: 30000,
  });

  const listQuery = useInfiniteQuery({
    queryKey: queryKeys.notifications(params),
    queryFn: async ({ pageParam = 1 }) => {
      const res = await notificationsApi.list(token!, { ...params, page: pageParam, limit: 20 });
      return {
        data: res.data ?? [],
        meta: (res.meta as any) ?? { page: 1, limit: 20, total: 0, unreadCount: 0, hasMore: false }
      };
    },
    initialPageParam: 1,
    getNextPageParam: (last) => {
      const meta = last?.meta ?? {};
      const page = Number(meta.page ?? 1);
      return meta.hasMore === true ? page + 1 : undefined;
    },
    enabled: isAuthenticated && !!token,
  });

  const notifications = listQuery.data?.pages.flatMap((p) => p.data) ?? [];
  const unreadCount = unreadQuery.data ?? listQuery.data?.pages[0]?.meta.unreadCount ?? 0;

  const markRead = useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id, token!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.notificationUnread });
    },
  });

  const markAllRead = useMutation({
    mutationFn: () => notificationsApi.markAllRead(token!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.notificationUnread });
    },
  });

  const deleteOne = useMutation({
    mutationFn: (id: string) => notificationsApi.delete(id, token!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.notificationUnread });
    },
  });

  const deleteAll = useMutation({
    mutationFn: () => notificationsApi.deleteAll(token!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.notificationUnread });
    },
  });

  return {
    notifications,
    unreadCount,
    isLoading: listQuery.isLoading,
    fetchNextPage: listQuery.fetchNextPage,
    hasMore: listQuery.hasNextPage,
    markRead: markRead.mutate,
    markAllRead: markAllRead.mutate,
    deleteOne: deleteOne.mutate,
    deleteAll: deleteAll.mutate,
  };
}
