'use client';

import { useQuery } from '@tanstack/react-query';
import type { PDPView } from '@repo/types';
import { catalogApi } from '@/lib/api';
import { useCompareStore, useCompareUI, type CompareEntry } from '@/stores/compare-store';

/**
 * Put the product in the comparison (opening the drawer), or take it out if
 * it is there. False when the comparison is full. The ONE implementation:
 * `useCompare().toggle` and the product card (`useCompareItem`) both run this.
 */
export function toggleCompareEntry(entry: CompareEntry): boolean {
  const store = useCompareStore.getState();
  if (store.hasItem(entry.productId)) {
    store.removeItem(entry.productId);
    return true;
  }
  const ok = store.addItem(entry);
  if (ok) useCompareUI.getState().openCompare();
  return ok;
}

export function useCompare() {
  const { items, addItem, removeItem, clear, hasItem, showDiffOnly, setShowDiffOnly } = useCompareStore();
  const ui = useCompareUI();

  const slugs = items.map((i) => i.slug);
  const query = useQuery({
    queryKey: ['compare', ...slugs],
    queryFn: async () => {
      const results = await Promise.allSettled(
        slugs.map(async (slug) => {
          const res = await catalogApi.getProduct(slug);
          return res.data?.product ?? null;
        }),
      );
      return results
        .filter((r): r is PromiseFulfilledResult<PDPView | null> => r.status === 'fulfilled')
        .map((r) => r.value)
        .filter((p): p is PDPView => Boolean(p));
    },
    enabled: slugs.length > 0,
    // Don't retry on server errors — a consistent 5xx on a compare slug
    // should not hammer the backend with repeated retries on every mount.
    retry: (failureCount, error) =>
      failureCount < 1 && !(error instanceof Error && 'status' in error && (error as { status: number }).status >= 500),
  });

  const add = (entry: CompareEntry) => {
    const ok = addItem(entry);
    if (ok) ui.openCompare();
    return ok;
  };

  const toggle = toggleCompareEntry;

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
