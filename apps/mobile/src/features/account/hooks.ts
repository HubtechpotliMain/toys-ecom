import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { qk } from '@/core/api/query-keys';
import { STALE } from '@/core/api/query-client';
import { errorMessage } from '@/core/api/errors';
import { toast } from '@/core/ui';
import type { AddressInput } from '@/core/api/types';
import { accountApi, contentApi } from './api';
import { authApi } from '@/features/auth/api';
import { useAuthStore } from '@/features/auth/store';

const authed = () => useAuthStore.getState().status === 'authenticated';

export function useAddresses() {
  const status = useAuthStore((s) => s.status);
  return useQuery({ queryKey: qk.account.addresses, queryFn: ({ signal }) => accountApi.addresses(signal), staleTime: STALE.minute, enabled: status === 'authenticated' });
}

export function useSaveAddress() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: AddressInput }) => (id ? accountApi.updateAddress(id, input) : accountApi.createAddress(input)),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.account.addresses });
      toast.success('Address saved');
    },
    onError: (err) => toast.error(errorMessage(err, "Couldn't save the address.")),
  });
}

export function useDeleteAddress() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => accountApi.deleteAddress(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.account.addresses });
      toast.success('Address removed');
    },
    onError: (err) => toast.error(errorMessage(err)),
  });
}

export function useProfile() {
  const status = useAuthStore((s) => s.status);
  return useQuery({ queryKey: qk.account.me, queryFn: () => authApi.me(), staleTime: STALE.minute, enabled: status === 'authenticated' });
}

export function useUpdateProfile() {
  const qc = useQueryClient();
  const refreshUser = useAuthStore((s) => s.refreshUser);
  return useMutation({
    mutationFn: (input: { firstName?: string; lastName?: string; phone?: string }) => authApi.updateProfile(input),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: qk.account.me });
      await refreshUser();
      toast.success('Profile updated');
    },
    onError: (err) => toast.error(errorMessage(err)),
  });
}

export function usePreferences() {
  const status = useAuthStore((s) => s.status);
  return useQuery({ queryKey: qk.account.preferences, queryFn: () => authApi.preferences(), staleTime: STALE.minute, enabled: status === 'authenticated' });
}

export function useUpdatePreferences() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof authApi.updatePreferences>[0]) => authApi.updatePreferences(input),
    onSuccess: (prefs) => qc.setQueryData(qk.account.preferences, prefs),
    onError: (err) => toast.error(errorMessage(err)),
  });
}

export function useSessions() {
  return useQuery({ queryKey: qk.account.sessions, queryFn: () => authApi.sessions(), staleTime: STALE.short, enabled: authed() });
}

export function useNotifications() {
  const status = useAuthStore((s) => s.status);
  const query = useInfiniteQuery({
    queryKey: qk.notifications.list,
    queryFn: ({ pageParam, signal }) => accountApi.notifications(pageParam, signal),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.meta.hasMore ? last.meta.page + 1 : undefined),
    staleTime: STALE.short,
    enabled: status === 'authenticated',
  });
  const items = useMemo(() => query.data?.pages.flatMap((p) => p.data) ?? [], [query.data]);
  return { ...query, items, unread: query.data?.pages[0]?.meta.unreadCount ?? 0 };
}

export function useUnreadCount() {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.notifications.unread,
    queryFn: ({ signal }) => accountApi.unreadCount(signal),
    staleTime: STALE.short,
    refetchInterval: 60_000,
    enabled: status === 'authenticated',
  });
}

export function useMarkNotificationRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => accountApi.markRead(id),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qk.notifications.all });
    },
  });
}

export function useMarkAllRead() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: () => accountApi.markAllRead(), onSettled: () => void qc.invalidateQueries({ queryKey: qk.notifications.all }) });
}

export function usePublicSettings() {
  return useQuery({ queryKey: qk.settings.public, queryFn: ({ signal }) => contentApi.settings(signal), staleTime: STALE.medium });
}

export function useFeatureFlags() {
  return useQuery({ queryKey: qk.settings.flags, queryFn: ({ signal }) => contentApi.flags(signal), staleTime: STALE.medium });
}

export function useFeatureFlag(key: string, fallback = false) {
  const { data } = useFeatureFlags();
  const flag = data?.find((f) => f.key === key);
  return flag ? flag.isEnabled : fallback;
}

export function useLoyaltyBalance() {
  const status = useAuthStore((s) => s.status);
  return useQuery({ queryKey: ['account', 'loyalty'], queryFn: ({ signal }) => accountApi.loyaltyBalance(signal), staleTime: STALE.minute, enabled: status === 'authenticated' });
}

export function usePolicy(slug: string) {
  return useQuery({ queryKey: qk.content.policy(slug), queryFn: ({ signal }) => contentApi.policy(slug, signal), staleTime: STALE.long, enabled: Boolean(slug) });
}

export function useCmsPage(slug: string) {
  return useQuery({ queryKey: qk.content.page(slug), queryFn: ({ signal }) => contentApi.page(slug, signal), staleTime: STALE.medium, enabled: Boolean(slug) });
}

export function useFaqs() {
  return useQuery({ queryKey: qk.content.faqs, queryFn: ({ signal }) => contentApi.faqs(signal), staleTime: STALE.long });
}

export function usePromotions() {
  return useQuery({ queryKey: qk.content.promotions, queryFn: ({ signal }) => contentApi.promotions(signal), staleTime: STALE.medium });
}
