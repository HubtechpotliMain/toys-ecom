'use client';

import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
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
      <Link href={`/products/${row.original.id}`} className="font-medium text-primary hover:underline">
        {row.original.name}
      </Link>
    ),
  },
  { accessorKey: 'brandName', header: 'Brand' },
  {
    accessorKey: 'basePrice',
    header: 'Price',
    cell: ({ row }) => formatCurrency(row.original.basePrice),
  },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => <Badge variant="secondary">{row.original.status}</Badge>,
  },
  {
    accessorKey: 'health.score',
    header: 'Quality',
    cell: ({ row }) => `${row.original.health.score}%`,
  },
  {
    id: 'actions',
    header: 'Actions',
    cell: ({ row }) => <ProductActions product={row.original} />,
  },
];

export default function ProductsPage() {
  const [search, setSearch] = useState('');

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: queryKeys.plm.search({ q: search }),
    queryFn: async () => {
      const res = await plmApi.search({ q: search || undefined, limit: 50 });
      // ApiResponseInterceptor unwraps `{ data, meta }` so `res.data` is the product array.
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
      <div className="mb-6">
        <SearchInput value={search} onChange={setSearch} placeholder="Search products..." />
      </div>
      {isError ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : (
        <DataTable columns={columns} data={data ?? []} loading={isLoading} />
      )}
    </>
  );
}
