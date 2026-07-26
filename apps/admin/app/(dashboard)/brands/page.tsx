'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import type { AdminBrandListItem } from '@repo/types';
import { ArrowDown, ArrowUp, Plus } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { brandsApi } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';
import { getQueryClient } from '@/lib/query-client';

export default function BrandsPage() {
  const queryClient = getQueryClient();
  const [search, setSearch] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: queryKeys.brands.list({ q: search }),
    queryFn: async () => {
      const res = await brandsApi.list({ q: search || undefined, limit: 200 });
      const payload = res.data as AdminBrandListItem[] | { data: AdminBrandListItem[] } | undefined;
      if (Array.isArray(payload)) return payload;
      if (payload && Array.isArray(payload.data)) return payload.data;
      return [];
    },
  });

  const rows = data ?? [];

  const deleteMutation = useMutation({
    mutationFn: (row: AdminBrandListItem) => brandsApi.delete(row.id),
    onSuccess: async () => {
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.brands.all });
    },
    onError: (err) => setActionError(getQueryErrorMessage(err)),
  });

  const reorderMutation = useMutation({
    mutationFn: (items: Array<{ id: string; sortOrder: number }>) => brandsApi.reorder(items),
    onSuccess: async () => {
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.brands.all });
    },
    onError: (err) => setActionError(getQueryErrorMessage(err)),
  });

  const move = (index: number, direction: -1 | 1) => {
    const next = index + direction;
    if (next < 0 || next >= rows.length) return;
    const swapped = [...rows];
    const a = swapped[index]!;
    const b = swapped[next]!;
    swapped[index] = b;
    swapped[next] = a;
    const items = swapped.map((row, i) => ({ id: row.id, sortOrder: i }));
    reorderMutation.mutate(items);
  };

  const columns: ColumnDef<AdminBrandListItem>[] = useMemo(
    () => [
      {
        accessorKey: 'name',
        header: 'Brand',
        cell: ({ row }) => (
          <Link href={`/brands/${row.original.id}/edit`} className="font-medium hover:underline">
            {row.original.name}
          </Link>
        ),
      },
      { accessorKey: 'slug', header: 'Slug' },
      {
        accessorKey: 'productCount',
        header: 'Products',
        cell: ({ row }) => row.original.productCount ?? 0,
      },
      {
        accessorKey: 'sortOrder',
        header: 'Sort',
        cell: ({ row }) => row.original.sortOrder ?? 0,
      },
      {
        accessorKey: 'isActive',
        header: 'Status',
        cell: ({ row }) => (
          <StatusBadge status={row.original.isActive ? 'active' : 'inactive'} />
        ),
      },
      {
        id: 'actions',
        header: 'Actions',
        cell: ({ row, table }) => {
          const index = table.getRowModel().rows.findIndex((r) => r.id === row.id);
          return (
            <div className="flex flex-wrap items-center gap-1">
              <Button
                variant="ghost"
                size="sm"
                disabled={index <= 0 || reorderMutation.isPending || !!search}
                onClick={() => move(index, -1)}
                aria-label="Move up"
              >
                <ArrowUp className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={index >= rows.length - 1 || reorderMutation.isPending || !!search}
                onClick={() => move(index, 1)}
                aria-label="Move down"
              >
                <ArrowDown className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="sm" asChild>
                <Link href={`/brands/${row.original.id}/edit`}>Edit</Link>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="text-destructive"
                disabled={deleteMutation.isPending}
                onClick={() => {
                  const count = row.original.productCount ?? 0;
                  const warning =
                    count > 0
                      ? `This brand has ${count} product(s). Delete "${row.original.name}" anyway?`
                      : `Delete brand "${row.original.name}"?`;
                  if (window.confirm(warning)) deleteMutation.mutate(row.original);
                }}
              >
                Delete
              </Button>
            </div>
          );
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, search, deleteMutation.isPending, reorderMutation.isPending],
  );

  return (
    <>
      <PageHeader
        title="Brands"
        description="Create, edit, reorder, and delete product brands"
        actions={
          <Button asChild>
            <Link href="/brands/new">
              <Plus className="mr-2 h-4 w-4" />
              New brand
            </Link>
          </Button>
        }
      />
      <div className="mb-6">
        <SearchInput value={search} onChange={setSearch} placeholder="Search brands..." />
        {search ? (
          <p className="mt-2 text-xs text-muted-foreground">Clear search to use up/down reorder.</p>
        ) : null}
        {actionError ? <p className="mt-2 text-sm text-destructive">{actionError}</p> : null}
      </div>
      {isError ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : (
        <DataTable columns={columns} data={rows} loading={isLoading} />
      )}
    </>
  );
}
