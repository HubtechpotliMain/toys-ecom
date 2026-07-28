'use client';

import type { PlmDashboardResponse } from '@repo/types';
import { plmApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { useApi } from './use-api';

export type ReadinessDashboardData = {
  readyToPublish: number;
  blocked: number;
  needsImprovement: number;
  topMissing: Array<{ key: string; count: number }>;
};

/** Shared PLM dashboard query — single key for cache invalidation. */
export function usePlmDashboard() {
  return useApi<PlmDashboardResponse>({
    queryKey: queryKeys.plm.dashboard,
    queryFn: async () => {
      const res = await plmApi.dashboard();
      if (!res.success || !res.data) throw new Error(res.error?.message ?? 'Failed to load PLM dashboard');
      return res.data as PlmDashboardResponse;
    },
    staleTime: 30_000,
  });
}

export function usePlmReadinessDashboard() {
  return useApi<ReadinessDashboardData>({
    queryKey: queryKeys.plm.readiness,
    queryFn: async () => {
      const res = await plmApi.readinessDashboard();
      if (!res.success || !res.data) throw new Error(res.error?.message ?? 'Failed to load readiness');
      return res.data as ReadinessDashboardData;
    },
    staleTime: 60_000,
  });
}

export function usePlmSearch(params: Record<string, string | number | boolean | undefined>, enabled = true) {
  return useApi({
    queryKey: queryKeys.plm.search(params),
    queryFn: async () => {
      const res = await plmApi.search(params);
      if (!res.success) throw new Error(res.error?.message ?? 'Search failed');
      return res.data as {
        data: Array<{
          id: string;
          name: string;
          slug: string;
          status: string;
          brandName?: string | null;
          imageUrl?: string | null;
          health?: { score: number };
        }>;
        meta?: { total: number; page: number; limit: number };
      };
    },
    enabled,
    staleTime: 15_000,
  });
}
