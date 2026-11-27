'use client';

import { useCallback, useMemo } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

/**
 * Orders list state, held in the URL so a filtered view can be refreshed,
 * bookmarked or shared and the browser Back button undoes a filter change.
 * `view` defaults to the fulfillment queue — the screen opens on work that is
 * legitimately ready to fulfil, never on every order ever placed.
 */
export const FILTER_KEYS = [
  'view',
  'stage',
  'q',
  'status',
  'paymentStatus',
  'paymentMethod',
  'shipmentStatus',
  // Live courier_shipments booking (manual / Amazon): partner key and normalized status.
  'partner',
  'courierStatus',
  'channel',
  'warehouseId',
  'fromDate',
  'toDate',
  'sort',
  'page',
] as const;
export type FilterKey = (typeof FILTER_KEYS)[number];
export type OrderFilters = Record<FilterKey, string>;

export const DEFAULT_VIEW = 'queue';
export const DEFAULT_SORT = 'newest';

/** Filters that narrow a view (counted in the "N filters" badge and cleared by Clear all). */
export const NARROWING_KEYS: FilterKey[] = [
  'status',
  'paymentStatus',
  'paymentMethod',
  'shipmentStatus',
  // Live courier_shipments booking (manual / Amazon): partner key and normalized status.
  'partner',
  'courierStatus',
  'channel',
  'warehouseId',
  'fromDate',
  'toDate',
];

export function readFilters(params: URLSearchParams): OrderFilters {
  const out = {} as OrderFilters;
  for (const key of FILTER_KEYS) out[key] = params.get(key) ?? '';
  if (!out.view) out.view = DEFAULT_VIEW;
  if (!out.sort) out.sort = DEFAULT_SORT;
  return out;
}

/** API params for list/overview/export: empty values dropped. */
export function toApiParams(f: OrderFilters, opts: { includePaging?: boolean } = {}) {
  const params: Record<string, string | number | undefined> = {};
  for (const key of FILTER_KEYS) {
    if (key === 'page') continue;
    if (f[key]) params[key] = f[key];
  }
  if (params.view !== 'queue') delete params.stage;
  if (opts.includePaging) params.page = Number(f.page) > 0 ? Number(f.page) : 1;
  return params;
}

export function useOrderFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const filters = useMemo(() => readFilters(new URLSearchParams(searchParams?.toString() ?? '')), [searchParams]);

  const update = useCallback(
    (patch: Partial<OrderFilters>, opts: { keepPage?: boolean } = {}) => {
      const next = new URLSearchParams(searchParams?.toString() ?? '');
      for (const [k, v] of Object.entries(patch)) {
        if (v) next.set(k, v);
        else next.delete(k);
      }
      // Any filter change returns to the first page; paging itself keeps it.
      if (!opts.keepPage && !('page' in patch)) next.delete('page');
      if (next.get('view') === DEFAULT_VIEW) next.delete('view');
      if (next.get('sort') === DEFAULT_SORT) next.delete('sort');
      if (next.get('view') && next.get('view') !== 'queue') next.delete('stage');
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [router, pathname, searchParams],
  );

  const clearNarrowing = useCallback(() => {
    const patch: Partial<OrderFilters> = { q: '' };
    for (const k of NARROWING_KEYS) patch[k] = '';
    update(patch);
  }, [update]);

  const activeCount = NARROWING_KEYS.filter((k) => filters[k]).length + (filters.q ? 1 : 0);

  return { filters, update, clearNarrowing, activeCount };
}
