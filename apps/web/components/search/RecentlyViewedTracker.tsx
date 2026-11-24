'use client';

import { useEffect } from 'react';
import type { CardView } from '@repo/types';
import { trackRecentlyViewed } from '@/lib/search/recently-viewed';
import { catalogApi } from '@/lib/api';

/** One beacon per product per page load, even if React re-runs the effect. */
const reported = new Set<string>();

export function RecentlyViewedTracker({ product }: { product: CardView }) {
  useEffect(() => {
    trackRecentlyViewed(product);
  }, [product]);

  useEffect(() => {
    if (!product.slug || reported.has(product.slug)) return;
    reported.add(product.slug);
    void catalogApi.recordView(product.slug);
  }, [product.slug]);

  return null;
}
