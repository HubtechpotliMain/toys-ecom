'use client';

import { useAuth } from '@/hooks/use-auth';
import { clientAuth } from '@/lib/auth-client';
import { recommendationsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import type { RecommendationBlock } from '@repo/types';
import { useQuery } from '@tanstack/react-query';

export function useRecommendations(block: RecommendationBlock, productId?: string, limit = 8) {
  const { token } = useAuth();
  const guestId = clientAuth.getGuestId();
  return useQuery({
    queryKey: queryKeys.recommendations(block, { productId, limit }),
    queryFn: async () => {
      const res = await recommendationsApi.getBlock(block, { productId, limit }, token, guestId);
      return res.data?.products ?? [];
    },
  });
}
