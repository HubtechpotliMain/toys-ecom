'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@repo/ui/button';
import { Card, CardContent } from '@repo/ui/card';
import { Input } from '@repo/ui/input';
import { cn } from '@repo/ui/utils';
import { ErrorState } from '@/components/error-state';
import type { SeoCatalogPage } from '@/components/seo/bulk-seo-types';
import { aiApi } from '@/lib/api';
import { altGalleryApi, type AltCatalogueFilters, type AltScope, type AltStatus } from '@/lib/api/alt-gallery';
import { queryKeys } from '@/lib/query-keys';
import { AltPlanDialog } from './alt-plan-dialog';
import { AltProgressStrip } from './alt-progress-strip';

const SELECT_CLASS = 'h-10 rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring';
const UI_MAX = 100;

const STATUS_BADGE: Record<AltStatus, { label: string; cls: string }> = {
  missing: { label: 'Missing', cls: 'bg-red-100 text-red-800' },
  weak: { label: 'Weak', cls: 'bg-amber-100 text-amber-800' },
  good: { label: 'Good', cls: 'bg-emerald-100 text-emerald-800' },
};

export function AltChooseProducts({ onOpenReview }: { onOpenReview: () => void }) {
  const qc = useQueryClient();
  const [filters, setFilters] = useState<AltCatalogueFilters & { status: string }>({ altStatus: 'any', status: 'published' });
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [allMatching, setAllMatching] = useState(false);
  const [scope, setScope] = useState<AltScope | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setFilters((f) => ({ ...f, search: search.trim() || undefined }));
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [search]);

  const params = { ...filters, status: filters.status === 'all' ? 'any' : filters.status, page, pageSize: 25 };
  const catalogue = useQuery({
    queryKey: queryKeys.ai.altGallery.catalogue(params),
    queryFn: () => altGalleryApi.catalogue(params),
    placeholderData: (prev) => prev,
  });
  // Category and brand lists: the Bulk AI SEO facets (same key, so the cache is shared).
  const facets = useQuery({
    queryKey: queryKeys.seo.bulkCatalog({ facets: true, productStatus: 'published' }),
    queryFn: async () => (await aiApi.seoCatalog({ facets: 1, limit: 1, productStatus: 'published' })).data as SeoCatalogPage,
    staleTime: 5 * 60_000,
  });

  const items = catalogue.data?.items ?? [];
  const total = catalogue.data?.total ?? 0;
  const allOnPage = items.length > 0 && items.every((i) => selected.has(i.productId));
  const selectedCount = allMatching ? Math.min(total, UI_MAX) : selected.size;

  const update = (patch: Partial<typeof filters>) => {
    setFilters((f) => ({ ...f, ...patch }));
    setPage(1);
    setAllMatching(false);
  };
  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else if (n.size < UI_MAX) n.add(id);
      return n;
    });
  const togglePage = () =>
    setSelected((s) => {
      const n = new Set(s);
      if (allOnPage) items.forEach((i) => n.delete(i.productId));
      else items.forEach((i) => n.size < UI_MAX && n.add(i.productId));
      return n;
    });

  const counts = catalogue.data?.counts;
  const scopeForRun = useMemo<AltScope>(() => {
    if (allMatching) {
      const { search: s, ...rest } = filters;
      return { filters: { ...rest, status: params.status, search: s } };
    }
    return { productIds: [...selected] };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- params.status derives from filters
  }, [allMatching, filters, selected]);

  return (
    <div className="space-y-4">
      <AltProgressStrip onOpenReview={onOpenReview} />

      {counts && (
        <div className="grid grid-cols-3 gap-3 md:max-w-xl">
          {(['missing', 'weak', 'good'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => update({ altStatus: filters.altStatus === s ? 'any' : s })}
              aria-pressed={filters.altStatus === s}
              className={cn('rounded-lg border p-3 text-left hover:bg-muted/50 focus:outline-none focus:ring-2 focus:ring-ring', filters.altStatus === s && 'border-primary bg-primary/5')}
            >
              <p className="text-2xl font-bold tabular-nums">{counts[s]}</p>
              <p className="text-xs text-muted-foreground">{STATUS_BADGE[s].label} alt text</p>
            </button>
          ))}
        </div>
      )}

      <Card>
        <CardContent className="grid gap-3 pt-6 md:grid-cols-3 xl:grid-cols-5">
          <Input aria-label="Search products" placeholder="Search name or slug…" value={search} onChange={(e) => setSearch(e.target.value)} className="xl:col-span-2" />
          <select aria-label="Alt status" className={SELECT_CLASS} value={filters.altStatus} onChange={(e) => update({ altStatus: e.target.value as AltCatalogueFilters['altStatus'] })}>
            <option value="any">Any alt status</option>
            <option value="missing">Missing alt text</option>
            <option value="weak">Weak alt text</option>
            <option value="good">Good alt text</option>
          </select>
          <select aria-label="Product status" className={SELECT_CLASS} value={filters.status} onChange={(e) => update({ status: e.target.value })}>
            <option value="published">Published only</option>
            <option value="draft">Unpublished (draft)</option>
            <option value="all">All statuses</option>
          </select>
          <select aria-label="Category" className={SELECT_CLASS} value={filters.categoryId ?? ''} onChange={(e) => update({ categoryId: e.target.value || undefined })}>
            <option value="">All categories</option>
            {facets.data?.facets?.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select aria-label="Brand" className={SELECT_CLASS} value={filters.brandId ?? ''} onChange={(e) => update({ brandId: e.target.value || undefined })}>
            <option value="">All brands</option>
            {facets.data?.facets?.brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span>
          {selectedCount > 0 ? <strong>{selectedCount} selected</strong> : 'Select products'} · {total} match
        </span>
        {total > 0 && !allMatching && (
          <Button size="sm" variant="outline" onClick={() => setAllMatching(true)}>
            Select all {Math.min(total, UI_MAX)} matching{total > UI_MAX ? ` (first ${UI_MAX})` : ''}
          </Button>
        )}
        {(allMatching || selected.size > 0) && (
          <Button size="sm" variant="ghost" onClick={() => { setAllMatching(false); setSelected(new Set()); }}>
            Clear
          </Button>
        )}
        <Button className="ml-auto" disabled={selectedCount === 0} onClick={() => setScope(scopeForRun)}>
          Generate alt text
        </Button>
      </div>

      {catalogue.isError ? (
        <ErrorState message="The catalogue list failed to load." error={catalogue.error} onRetry={() => void catalogue.refetch()} />
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="w-10 p-2">
                  <input type="checkbox" aria-label="Select all on this page" checked={allOnPage || allMatching} disabled={allMatching} onChange={togglePage} />
                </th>
                <th className="p-2">Product</th>
                <th className="p-2">Images</th>
                <th className="p-2">Weak / missing</th>
                <th className="p-2">Pending drafts</th>
                <th className="p-2">Last run</th>
              </tr>
            </thead>
            <tbody>
              {items.map((i) => (
                <tr key={i.productId} className="border-t">
                  <td className="p-2">
                    <input type="checkbox" aria-label={`Select ${i.name}`} checked={allMatching || selected.has(i.productId)} disabled={allMatching} onChange={() => toggle(i.productId)} />
                  </td>
                  <td className="p-2">
                    <div className="flex items-center gap-2">
                      {i.thumbnailUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element -- catalogue thumbnail (320px rendition)
                        <img src={i.thumbnailUrl} alt="" loading="lazy" className="h-10 w-10 rounded border bg-muted object-contain" />
                      ) : (
                        <div className="h-10 w-10 rounded border bg-muted" aria-hidden />
                      )}
                      <div className="min-w-0">
                        <Link href={`/products/${i.productId}`} className="block truncate font-medium hover:underline">
                          {i.name}
                        </Link>
                        <span className={cn('rounded px-1.5 py-0.5 text-[11px] font-medium', STATUS_BADGE[i.altStatus].cls)}>{STATUS_BADGE[i.altStatus].label}</span>
                      </div>
                    </div>
                  </td>
                  <td className="p-2 tabular-nums">{i.images}</td>
                  <td className="p-2 tabular-nums">
                    {i.weak} / {i.missing}
                  </td>
                  <td className="p-2 tabular-nums">{i.pendingDrafts + i.needsManual || '–'}</td>
                  <td className="p-2 text-xs text-muted-foreground">{i.lastRunAt ? new Date(i.lastRunAt).toLocaleDateString('en-IN') : '–'}</td>
                </tr>
              ))}
              {!items.length && !catalogue.isLoading && (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-muted-foreground">
                    No products match these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {total > 25 && (
        <div className="flex items-center justify-end gap-2 text-sm">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Previous
          </Button>
          <span>
            Page {page} of {Math.ceil(total / 25)}
          </span>
          <Button size="sm" variant="outline" disabled={page * 25 >= total} onClick={() => setPage((p) => p + 1)}>
            Next
          </Button>
        </div>
      )}

      <AltPlanDialog
        scope={scope}
        onClose={() => setScope(null)}
        onStarted={() => {
          setScope(null);
          setSelected(new Set());
          setAllMatching(false);
          void qc.invalidateQueries({ queryKey: queryKeys.ai.altGallery.all });
        }}
      />
    </div>
  );
}
