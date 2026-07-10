'use client';

import { useEffect } from 'react';
import type { ProductListItem } from '@repo/types';
import { trackRecentlyViewed } from '@/lib/search/recently-viewed';

export function RecentlyViewedTracker({ product }: { product: ProductListItem }) {
  useEffect(() => {
    trackRecentlyViewed(product);
  }, [product]);

  return null;
}
