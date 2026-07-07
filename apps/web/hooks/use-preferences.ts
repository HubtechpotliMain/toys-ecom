'use client';

import { useAuth } from '@/hooks/use-auth';
import { accountApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import type { CustomerPreferences } from '@repo/types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export function usePreferences() {
  const { token, isAuthenticated } = useAuth();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: queryKeys.preferences,
    queryFn: async () => {
      const res = await accountApi.getPreferences(token!);
      return res.data;
    },
    enabled: isAuthenticated && !!token,
  });

  const update = useMutation({
    mutationFn: (data: Partial<CustomerPreferences>) => accountApi.updatePreferences(data, token!),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.preferences }),
  });

  return { preferences: query.data, isLoading: query.isLoading, update: update.mutateAsync, isUpdating: update.isPending };
}
