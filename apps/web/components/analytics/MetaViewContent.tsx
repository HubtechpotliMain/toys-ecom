'use client';

import { useEffect } from 'react';
import { trackViewItem } from '@/lib/analytics/events';

/** GA4 `view_item` + Meta `ViewContent`, once per product page visit. `id` is the product slug. */
export function MetaViewContent({
  id,
  name,
  price,
  category,
  brand,
}: {
  id: string;
  name: string;
  price: string | number;
  category?: string | null;
  brand?: string | null;
}) {
  useEffect(() => {
    trackViewItem({ id, name, price, category, brand });
  }, [id, name, price, category, brand]);
  return null;
}
