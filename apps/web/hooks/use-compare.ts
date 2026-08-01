'use client';

import { useQuery } from '@tanstack/react-query';
import type { PDPView } from '@repo/types';
import { catalogApi } from '@/lib/api';
import { useCompareStore, useCompareUI, type CompareEntry } from '@/stores/compare-store';

export function useCompare() {
  const { items, addItem, removeItem, clear, hasItem, showDiffOnly, setShowDiffOnly } = useCompareStore();
  const ui = useCompareUI();

  const slugs = items.map((i) => i.slug);
  const query = useQuery({
    queryKey: ['compare', ...slugs],
    queryFn: async () => {
      const results = await Promise.all(
        slugs.map(async (slug) => {
          const res = await catalogApi.getProduct(slug);
          return res.data?.product ?? null;
        }),
      );
      return results.filter((p): p is PDPView => Boolean(p));
    },
    enabled: slugs.length > 0,
  });

  const add = (entry: CompareEntry) => {
    const ok = addItem(entry);
    if (ok) ui.openCompare();
    return ok;
  };

  const toggle = (entry: CompareEntry) => {
    if (hasItem(entry.productId)) {
      removeItem(entry.productId);
      return true;
    }
    return add(entry);
  };

  return {
    items,
    products: query.data ?? [],
    isLoading: query.isLoading,
    count: items.length,
    showDiffOnly,
    setShowDiffOnly,
    add,
    toggle,
    remove: removeItem,
    clear,
    hasItem,
    ...ui,
  };
}
