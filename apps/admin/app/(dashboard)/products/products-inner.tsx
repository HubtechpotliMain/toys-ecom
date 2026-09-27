'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { ColumnDef } from '@tanstack/react-table';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { plmApi } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';
import { getQueryClient } from '@/lib/query-client';
import { formatCurrency } from '@/lib/utils';

interface PlmProductRow {
  id: string;
  name: string;
  slug: string;
  status: string;
  brandName: string | null;
  basePrice: string;
  health: { score: number };
}

const PAGE_SIZE = 25;

const SYSTEM_VIEWS: Array<{ id: string; label: string; status?: string }> = [
  { id: 'all', label: 'All products' },
  { id: 'draft', label: 'Drafts', status: 'draft' },
  { id: 'pending_approval', label: 'Pending approval', status: 'pending_approval' },
  { id: 'published', label: 'Published', status: 'published' },
  { id: 'changes_requested', label: 'Changes requested', status: 'changes_requested' },
  { id: 'archived', label: 'Archived', status: 'archived' },
];

/**
 * The one action a product needs next, by lifecycle status. The wizard opens
 * on the matching step via `?step=`; the API decides whether the action is
 * actually allowed (the panel on that step explains if not).
 */
function lifecycleAction(product: PlmProductRow): { label: string; href: string } {
  const score = product.health?.score ?? 0;
  switch (product.status) {
    case 'pending_approval':
      return { label: 'Approve', href: `/products/${product.id}?step=approval` };
    case 'approved':
    case 'scheduled':
      return { label: 'Publish', href: `/products/${product.id}?step=approval` };
    case 'published':
      return { label: 'View product', href: `/products/${product.id}/preview` };
    case 'changes_requested':
      return { label: 'Fix product', href: `/products/${product.id}?step=review` };
    case 'archived':
      return { label: 'Restore', href: `/products/${product.id}?step=approval` };
    default:
      return score >= 90
        ? { label: 'Review', href: `/products/${product.id}?step=review` }
        : score < 50
          ? { label: 'Fix product', href: `/products/${product.id}?step=review` }
          : { label: 'Continue editing', href: `/products/${product.id}` };
  }
}

function ProductActions({ product }: { product: PlmProductRow }) {
  const queryClient = getQueryClient();
  const [error, setError] = useState<string | null>(null);

  const deleteMutation = useMutation({
    mutationFn: () => plmApi.delete(product.id),
    onSuccess: async () => {
      setError(null);
      await queryClient.invalidateQueries({ queryKey: ['plm'] });
      await queryClient.invalidateQueries({ queryKey: queryKeys.products.all });
    },
    onError: (err) => setError(getQueryErrorMessage(err)),
  });

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex justify-end gap-1">
        <Button variant="outline" size="xs" className="h-8 px-2" asChild>
          <Link href={lifecycleAction(product).href} data-testid="product-lifecycle-action">
            {lifecycleAction(product).label}
          </Link>
        </Button>
        <Button variant="ghost" size="xs" className="h-8 w-8 p-0" asChild>
          <Link href={`/products/${product.id}`} title="Edit product" aria-label="Edit product">
            <Pencil className="h-3.5 w-3.5" />
          </Link>
        </Button>
        <Button
          variant="ghost"
          size="xs"
          className="h-8 w-8 p-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          disabled={deleteMutation.isPending}
          title="Delete product"
          aria-label="Delete product"
          onClick={() => {
            if (
              window.confirm(
                `Delete "${product.name}"? This soft-deletes the product (restorable via bulk operations).`,
              )
            ) {
              deleteMutation.mutate();
            }
          }}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
      {error ? (
        <p className="max-w-[200px] whitespace-normal text-xs text-destructive">{error}</p>
      ) : null}
    </div>
  );
}

/** Catalogue completeness, as a bar rather than a bare percentage. */
function QualityScore({ score }: { score: number }) {
  const value = Math.max(0, Math.min(100, Math.round(score)));
  const tone =
    value >= 80 ? 'bg-emerald-500' : value >= 50 ? 'bg-amber-500' : 'bg-red-500';
  return (
    <div className="flex items-center gap-2">
      <span className="h-1.5 w-16 overflow-hidden rounded-full bg-muted">
        <span className={`block h-full rounded-full ${tone}`} style={{ width: `${value}%` }} />
      </span>
      <span className="tabular-nums text-xs text-muted-foreground">{value}%</span>
    </div>
  );
}

const columns: ColumnDef<PlmProductRow>[] = [
  {
    accessorKey: 'name',
    header: 'Product',
    // Max-width prevents a single long product name from pushing the table
    // wider than the viewport. Overflow is hidden so the row stays compact;
    // the full value is still reachable via tooltip on hover.
    cell: ({ row }) => (
      <div className="max-w-[320px]">
        <p className="truncate font-medium" title={row.original.name}>
          {row.original.name}
        </p>
        <p className="truncate text-xs text-muted-foreground" title={`/${row.original.slug}`}>
          /{row.original.slug}
        </p>
      </div>
    ),
  },
  {
    accessorKey: 'brandName',
    // Brand names are short; cap to prevent outlier widths.
    cell: ({ row }) => (
      <span className="max-w-[140px] truncate" title={row.original.brandName ?? ''}>
        {row.original.brandName ?? '—'}
      </span>
    ),
  },
  {
    accessorKey: 'status',
    header: 'Status',
  },
  {
    accessorKey: 'basePrice',
    header: 'Price',
    cell: ({ row }) => (
      <span className="whitespace-nowrap tabular-nums font-medium">
        {formatCurrency(row.original.basePrice)}
      </span>
    ),
  },
  {
    accessorKey: 'health',
    header: 'Quality',
    cell: ({ row }) => <QualityScore score={row.original.health?.score ?? 0} />,
  },
  {
    id: 'actions',
    header: 'Actions',
    // min-w-0 allows this flex child to shrink below its content width; the
    // inner buttons keep their intrinsic size so icons never clip.
    cell: ({ row }) => <div className="min-w-0"><ProductActions product={row.original} /></div>,
  },
];

export default function ProductsPageInner() {
  const searchParams = useSearchParams();
  const initialQ = searchParams.get('q') ?? '';
  const initialStatus = searchParams.get('status') ?? '';
  const initialPage = Math.max(0, (Number(searchParams.get('page')) || 1) - 1);
  const [search, setSearch] = useState(initialQ);
  const [status, setStatus] = useState(initialStatus);
  // Zero-based to match DataTable; the URL carries it one-based so a shared
  // link or a browser refresh lands on the same page.
  const [pageIndex, setPageIndex] = useState(initialPage);

  useEffect(() => {
    setSearch(initialQ);
    setStatus(initialStatus);
    setPageIndex(initialPage);
  }, [initialQ, initialStatus, initialPage]);

  // A new search or lifecycle view starts from the first page.
  const changeSearch = (value: string) => { setSearch(value); setPageIndex(0); };
  const changeStatus = (value: string) => { setStatus(value); setPageIndex(0); };

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: queryKeys.plm.search({ q: search, status: status || undefined, page: pageIndex + 1 }),
    placeholderData: (prev) => prev,
    queryFn: async () => {
      const res = await plmApi.search({
        q: search || undefined,
        status: status || undefined,
        limit: PAGE_SIZE,
        page: pageIndex + 1,
      });
      // The API returns { data, meta: { total } }. A bare array is tolerated
      // for older responses; it simply disables server paging.
      const payload = res.data as
        | PlmProductRow[]
        | { data: PlmProductRow[]; meta?: { total?: number } }
        | undefined;
      if (Array.isArray(payload)) return { rows: payload, total: undefined as number | undefined };
      if (payload && Array.isArray(payload.data)) return { rows: payload.data, total: payload.meta?.total };
      return { rows: [] as PlmProductRow[], total: 0 };
    },
  });
  const rows = data?.rows ?? [];

  return (
    <>
      <PageHeader
        title="Products"
        description="Manage your product catalog with lifecycle status"
        actions={
          <Button asChild>
            <Link href="/products/new">
              <Plus className="mr-2 h-4 w-4" />
              Add Product
            </Link>
          </Button>
        }
      />
      {/* Lifecycle views read as one control rather than six loose buttons. */}
      <div
        role="tablist"
        aria-label="Product lifecycle views"
        className="mb-4 inline-flex items-center gap-1 rounded-[10px] border border-black/[0.06] bg-card p-1 shadow-soft"
      >
        {SYSTEM_VIEWS.map((view) => {
          const active = (view.status ?? '') === status;
          return (
            <button
              key={view.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => changeStatus(view.status ?? '')}
              className={
                active
                  ? 'rounded-lg bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground'
                  : 'rounded-lg px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground'
              }
            >
              {view.label}
            </button>
          );
        })}
      </div>
      <div className="mb-4">
        <SearchInput
          value={search}
          onChange={changeSearch}
          placeholder="Search name, slug, SKU, barcode, brand…"
        />
      </div>
      {isError ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : (
        <DataTable
          columns={columns}
          data={rows}
          loading={isLoading}
          pageSize={PAGE_SIZE}
          rowCount={data?.total}
          pageIndex={pageIndex}
          onPageChange={setPageIndex}
          emptyMessage={search ? `No products match "${search}".` : 'No products in this view yet.'}
        />
      )}
    </>
  );
}
