import { useQueries, useQuery } from '@tanstack/react-query';
import { qk } from '@/core/api/query-keys';
import { STALE } from '@/core/api/query-client';
import { catalogApi } from '@/features/catalog/api';

/**
 * Home makes exactly two requests above the fold (aggregated homepage +
 * banner slots); CMS blocks, merchandising sections and age groups are
 * deferred until the first frame has painted.
 */
export function useHomeData() {
  const [data, banners] = useQueries({
    queries: [
      { queryKey: qk.home.data, queryFn: ({ signal }) => catalogApi.homepage(signal), staleTime: STALE.minute },
      { queryKey: qk.home.banners, queryFn: ({ signal }) => catalogApi.homepageBanners(signal), staleTime: STALE.minute },
    ],
  });
  return { data, banners };
}

export function useHomeDeferred(enabled: boolean) {
  const [cms, sections, ageGroups] = useQueries({
    queries: [
      { queryKey: qk.home.cms, queryFn: ({ signal }) => catalogApi.cmsHomepage(signal), staleTime: STALE.minute, enabled },
      { queryKey: qk.home.sections, queryFn: ({ signal }) => catalogApi.contentSections('homepage', signal), staleTime: STALE.medium, enabled },
      { queryKey: qk.home.ageGroups, queryFn: ({ signal }) => catalogApi.ageGroups(signal), staleTime: STALE.long, enabled },
    ],
  });
  return { cms, sections, ageGroups };
}

export function useRecommendations(block: string, enabled = true) {
  return useQuery({
    queryKey: qk.home.recommendations(block),
    queryFn: ({ signal }) => catalogApi.recommendations(block, signal),
    staleTime: STALE.minute,
    enabled,
  });
}
