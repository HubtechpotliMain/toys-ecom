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
import { PRODUCT_COLUMN_WIDTHS } from './product-list-layout';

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

/**
 * The table divides the available width rather than being sized by its content,
 * so Actions stays inside the viewport at every normal desktop width and nothing
 * has to be scrolled to reach Edit / View / Delete.
 *
 * The widths live in `product-list-layout.ts`, where `product-list-layout.test.ts`
 * asserts they fit at 1920 / 1600 / 1440 / 1366 / 1280 — so adding a column or
 * widening one cannot silently bring the scrollbar back. Product and Brand
 * truncate with the full value kept in a `title` tooltip: nothing is hidden.
 */
const columns: ColumnDef<PlmProductRow>[] = [
  {
    accessorKey: 'name',
    header: 'Product',
    meta: { width: PRODUCT_COLUMN_WIDTHS.name ?? undefined, className: 'max-w-0' },
    cell: ({ row }) => (
      <div className="min-w-0">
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
    header: 'Brand',
    meta: { width: PRODUCT_COLUMN_WIDTHS.brandName, className: 'max-w-0' },
    // `truncate` needs a block box to have an effect — on the bare inline
    // <span> this used to be, overflow and max-width were both ignored and a
    // long brand name widened the whole table.
    cell: ({ row }) => (
      <p className="truncate" title={row.original.brandName ?? ''}>
        {row.original.brandName ?? '—'}
      </p>
    ),
  },
  {
    accessorKey: 'status',
    header: 'Status',
    // Wide enough for the longest label ("Pending approval") without the badge
    // spilling out of its fixed-width cell.
    meta: { width: PRODUCT_COLUMN_WIDTHS.status, className: 'px-3', headerClassName: 'px-3' },
    cell: ({ row }) => <StatusBadge status={row.original.status} />,
  },
  {
    accessorKey: 'basePrice',
    header: 'Price',
    meta: { width: PRODUCT_COLUMN_WIDTHS.basePrice, className: 'text-right', headerClassName: 'text-right' },
    cell: ({ row }) => (
      <span className="tabular-nums font-medium">{formatCurrency(row.original.basePrice)}</span>
    ),
  },
  {
    accessorKey: 'health',
    header: 'Quality',
    meta: { width: PRODUCT_COLUMN_WIDTHS.health, className: 'px-3', headerClassName: 'px-3' },
    cell: ({ row }) => <QualityScore score={row.original.health?.score ?? 0} />,
  },
  {
    id: 'actions',
    header: 'Actions',
    // Pinned right: if an unusually narrow window or a zoomed-in browser still
    // forces the table to scroll, the actions stay on screen rather than
    // disappearing off the right edge.
    meta: { width: PRODUCT_COLUMN_WIDTHS.actions, stickyRight: true, headerClassName: 'text-right' },
    cell: ({ row }) => <ProductActions product={row.original} />,
  },
];

/**
 * Below 1280px a six-column table cannot fit the viewport, so the same rows —
 * every field and every action, nothing dropped — render as cards instead.
 */
function ProductCards({ rows, emptyMessage }: { rows: PlmProductRow[]; emptyMessage: string }) {
  if (!rows.length) {
    return (
      <div className="rounded-card border border-black/[0.06] bg-card p-8 text-center shadow-soft">
        <p className="text-body-sm text-muted-foreground">{emptyMessage}</p>
      </div>
    );
  }
  return (
    <ul className="space-y-2">
      {rows.map((product) => (
        <li
          key={product.id}
          className="rounded-card border border-black/[0.06] bg-card p-3 shadow-soft"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate font-medium" title={product.name}>
                {product.name}
              </p>
              <p className="truncate text-xs text-muted-foreground">/{product.slug}</p>
            </div>
            <StatusBadge status={product.status} />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="truncate">{product.brandName ?? 'No brand'}</span>
            <span className="tabular-nums font-medium text-foreground">
              {formatCurrency(product.basePrice)}
            </span>
            <QualityScore score={product.health?.score ?? 0} />
          </div>
          <div className="mt-2 border-t border-black/[0.05] pt-2">
            <ProductActions product={product} />
          </div>
        </li>
      ))}
    </ul>
  );
}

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
  const emptyMessage = search
    ? `No products match "${search}".`
    : 'No products in this view yet.';
  // The card list paginates against the same server total as the table, so the
  // two layouts can never disagree about which page is showing.
  const totalPages = Math.ceil((data?.total ?? rows.length) / PAGE_SIZE);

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
        <>
          {/* Desktop (≥1024px): one fixed-layout table that fits the viewport. */}
          <div className="hidden xl:block">
            <DataTable
              columns={columns}
              data={rows}
              loading={isLoading}
              layout="fixed"
              pageSize={PAGE_SIZE}
              rowCount={data?.total}
              pageIndex={pageIndex}
              onPageChange={setPageIndex}
              emptyMessage={emptyMessage}
            />
          </div>
          {/* Phone & tablet: the same rows and the same actions, as cards. */}
          <div className="space-y-3 xl:hidden">
            {isLoading ? (
              <ul className="space-y-2">
                {Array.from({ length: 5 }).map((_, i) => (
                  <li
                    key={i}
                    className="h-24 animate-pulse rounded-card border border-black/[0.06] bg-card shadow-soft"
                  />
                ))}
              </ul>
            ) : (
              <ProductCards rows={rows} emptyMessage={emptyMessage} />
            )}
            {totalPages > 1 ? (
              <div className="flex items-center justify-between gap-3">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pageIndex === 0}
                  onClick={() => setPageIndex(pageIndex - 1)}
                >
                  Previous
                </Button>
                <span className="text-xs text-muted-foreground">
                  Page {pageIndex + 1} of {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pageIndex + 1 >= totalPages}
                  onClick={() => setPageIndex(pageIndex + 1)}
                >
                  Next
                </Button>
              </div>
            ) : null}
          </div>
        </>
      )}
    </>
  );
}
