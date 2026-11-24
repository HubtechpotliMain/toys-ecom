'use client';

import { useAuth } from '@/hooks/use-auth';
import { clientAuth } from '@/lib/auth-client';
import { cxApi, recommendationsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import type { RecommendationBlock } from '@repo/types';
import { useQuery } from '@tanstack/react-query';
import { createRecommendationBatcher } from '@/lib/recommendation-batcher';

// One batcher per page load: rails that mount together share one request.
const batchedRecommendations = createRecommendationBatcher(cxApi.getRecommendations);

/** Prefer CX recommendation gateway; fall back to legacy /recommendations */
export function useRecommendations(block: RecommendationBlock, productId?: string, limit = 8) {
  const { token } = useAuth();
  const guestId = clientAuth.getGuestId();
  return useQuery({
    queryKey: queryKeys.recommendations(block, { productId, limit }),
    queryFn: async () => {
      try {
        const res = await batchedRecommendations(block, { productId, limit }, token, guestId);
        return res.data?.products ?? [];
      } catch {
        const res = await recommendationsApi.getBlock(block, { productId, limit }, token, guestId);
        return res.data?.products ?? [];
      }
    },
  });
}

export function trackRecommendationClick(
  block: string,
  productId: string,
  position?: number,
  surface = 'web',
) {
  const guestId = clientAuth.getGuestId();
  void cxApi.trackRecClick({ block, productId, position, surface }, null, guestId);
}
