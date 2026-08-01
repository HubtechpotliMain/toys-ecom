'use client';

import { useEffect } from 'react';
import type { CardView } from '@repo/types';
import { trackRecentlyViewed } from '@/lib/search/recently-viewed';

export function RecentlyViewedTracker({ product }: { product: CardView }) {
  useEffect(() => {
    trackRecentlyViewed(product);
  }, [product]);

  return null;
}
