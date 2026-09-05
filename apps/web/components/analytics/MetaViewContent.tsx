'use client';

import { useEffect } from 'react';
import { fbqViewContent } from '@/lib/meta-pixel';

/** Fires the Meta `ViewContent` event once per product page visit. */
export function MetaViewContent({
  id,
  name,
  price,
  category,
}: {
  id: string;
  name: string;
  price: string | number;
  category?: string | null;
}) {
  useEffect(() => {
    fbqViewContent({ id, name, price, category });
  }, [id, name, price, category]);
  return null;
}
