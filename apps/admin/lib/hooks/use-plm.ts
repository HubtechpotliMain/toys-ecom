'use client';

import { useQuery } from '@tanstack/react-query';
import type { PlmDashboardResponse } from '@repo/types';
import { plmApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export type ReadinessDashboardData = {
  readyToPublish: number;
  blocked: number;
  needsImprovement: number;
  topMissing: Array<{ key: string; count: number }>;
};

/** Shared PLM dashboard query — single key for cache invalidation. */
export function usePlmDashboard() {
  return useQuery({
    queryKey: queryKeys.plm.dashboard,
    queryFn: async () => {
      const res = await plmApi.dashboard();
      return res.data as PlmDashboardResponse;
    },
    staleTime: 30_000,
    retry: 2,
  });
}

export function usePlmReadinessDashboard() {
  return useQuery({
    queryKey: queryKeys.plm.readiness,
    queryFn: async () => {
      const res = await plmApi.readinessDashboard();
      return res.data as ReadinessDashboardData;
    },
    staleTime: 60_000,
    retry: 1,
  });
}

export function usePlmSearch(params: Record<string, string | number | boolean | undefined>, enabled = true) {
  return useQuery({
    queryKey: queryKeys.plm.search(params),
    queryFn: async () => {
      const res = await plmApi.search(params);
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
    retry: 1,
  });
}
