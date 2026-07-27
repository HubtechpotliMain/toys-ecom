'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { ColumnDef } from '@tanstack/react-table';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Badge } from '@repo/ui/badge';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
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

const SYSTEM_VIEWS: Array<{ id: string; label: string; status?: string }> = [
  { id: 'all', label: 'All products' },
  { id: 'draft', label: 'Drafts', status: 'draft' },
  { id: 'pending_approval', label: 'Pending approval', status: 'pending_approval' },
  { id: 'published', label: 'Published', status: 'published' },
  { id: 'changes_requested', label: 'Changes requested', status: 'changes_requested' },
  { id: 'archived', label: 'Archived', status: 'archived' },
];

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
      <div className="flex gap-1">
        <Button variant="ghost" size="sm" asChild>
          <Link href={`/products/${product.id}`}>
            <Pencil className="mr-1 h-3.5 w-3.5" />
            Edit
          </Link>
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="text-destructive hover:text-destructive"
          disabled={deleteMutation.isPending}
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
          <Trash2 className="mr-1 h-3.5 w-3.5" />
          Delete
        </Button>
      </div>
      {error ? <p className="max-w-[200px] text-xs text-destructive">{error}</p> : null}
    </div>
  );
}

const columns: ColumnDef<PlmProductRow>[] = [
  {
    accessorKey: 'name',
    header: 'Product',
    cell: ({ row }) => (
      <div>
        <p className="font-medium">{row.original.name}</p>
        <p className="text-xs text-muted-foreground">/{row.original.slug}</p>
      </div>
    ),
  },
  {
    accessorKey: 'brandName',
    header: 'Brand',
    cell: ({ row }) => row.original.brandName ?? '—',
  },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => <Badge variant="outline">{row.original.status}</Badge>,
  },
  {
    accessorKey: 'basePrice',
    header: 'Price',
    cell: ({ row }) => formatCurrency(Number(row.original.basePrice)),
  },
  {
    accessorKey: 'health',
    header: 'Quality',
    cell: ({ row }) => `${row.original.health?.score ?? 0}%`,
  },
  {
    id: 'actions',
    header: 'Actions',
    cell: ({ row }) => <ProductActions product={row.original} />,
  },
];

export default function ProductsPageInner() {
  const searchParams = useSearchParams();
  const initialQ = searchParams.get('q') ?? '';
  const initialStatus = searchParams.get('status') ?? '';
  const [search, setSearch] = useState(initialQ);
  const [status, setStatus] = useState(initialStatus);

  useEffect(() => {
    setSearch(initialQ);
    setStatus(initialStatus);
  }, [initialQ, initialStatus]);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: queryKeys.plm.search({ q: search, status: status || undefined }),
    queryFn: async () => {
      const res = await plmApi.search({
        q: search || undefined,
        status: status || undefined,
        limit: 50,
      });
      const payload = res.data as PlmProductRow[] | { data: PlmProductRow[] } | undefined;
      if (Array.isArray(payload)) return payload;
      if (payload && Array.isArray(payload.data)) return payload.data;
      return [];
    },
  });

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
      <div className="mb-4 flex flex-wrap gap-2">
        {SYSTEM_VIEWS.map((view) => {
          const active = (view.status ?? '') === status;
          return (
            <Button
              key={view.id}
              size="sm"
              variant={active ? 'default' : 'outline'}
              onClick={() => setStatus(view.status ?? '')}
            >
              {view.label}
            </Button>
          );
        })}
      </div>
      <div className="mb-6">
        <SearchInput value={search} onChange={setSearch} placeholder="Search name, slug, SKU, barcode, brand…" />
      </div>
      {isError ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : (
        <DataTable columns={columns} data={data ?? []} loading={isLoading} />
      )}
    </>
  );
}
