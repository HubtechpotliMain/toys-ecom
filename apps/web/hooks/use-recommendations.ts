'use client';

import { useAuth } from '@/hooks/use-auth';
import { clientAuth } from '@/lib/auth-client';
import { cxApi, recommendationsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import type { RecommendationBlock } from '@repo/types';
import { useQuery } from '@tanstack/react-query';

/** Prefer CX recommendation gateway; fall back to legacy /recommendations */
export function useRecommendations(block: RecommendationBlock, productId?: string, limit = 8) {
  const { token } = useAuth();
  const guestId = clientAuth.getGuestId();
  return useQuery({
    queryKey: queryKeys.recommendations(block, { productId, limit }),
    queryFn: async () => {
      try {
        const res = await cxApi.getRecommendations(block, { productId, limit }, token, guestId);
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
