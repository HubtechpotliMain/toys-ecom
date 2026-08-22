'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import type { AdminCategoryListItem } from '@repo/types';
import { Button } from '@repo/ui/button';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { categoriesApi } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';
import { getQueryClient } from '@/lib/query-client';

export default function CategoriesPage() {
  const queryClient = getQueryClient();
  const [search, setSearch] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.categories.list({ q: search }),
    queryFn: async () => {
      const res = await categoriesApi.list({ q: search || undefined, limit: 100 });
      return (res.data ?? []) as AdminCategoryListItem[];
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (row: AdminCategoryListItem) => categoriesApi.delete(row.id),
    onSuccess: () => {
      setActionError(null);
      queryClient.invalidateQueries({ queryKey: queryKeys.categories.all });
    },
    onError: (err) => setActionError(getQueryErrorMessage(err)),
  });

  const columns: ColumnDef<AdminCategoryListItem>[] = [
    {
      accessorKey: 'name',
      header: 'Name',
      cell: ({ row }) => (
        <Link
          href={`/categories/${row.original.id}/edit`}
          className="font-medium hover:underline"
        >
          {row.original.name}
        </Link>
      ),
    },
    { accessorKey: 'slug', header: 'Slug' },
    {
      accessorKey: 'parentName',
      header: 'Parent',
      cell: ({ row }) => row.original.parentName ?? '—',
    },
    {
      accessorKey: 'productCount',
      header: 'Products',
      cell: ({ row }) => row.original.productCount ?? 0,
    },
    {
      accessorKey: 'isFeatured',
      header: 'Featured',
      cell: ({ row }) => (row.original.isFeatured ? 'Yes' : '—'),
    },
    {
      accessorKey: 'sortOrder',
      header: 'Sort',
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
      cell: ({ row }) => (
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" asChild>
            <Link href={`/categories/${row.original.id}/edit`}>Edit</Link>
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
                  ? `This category has ${count} published product(s). Delete "${row.original.name}" anyway?`
                  : `Delete category "${row.original.name}"?`;
              if (window.confirm(warning)) {
                deleteMutation.mutate(row.original);
              }
            }}
          >
            Delete
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Categories"
        description="Organize products into categories"
        actions={
          <Button asChild>
            <Link href="/categories/new">New category</Link>
          </Button>
        }
      />
      <div className="mb-6">
        <SearchInput value={search} onChange={setSearch} placeholder="Search categories..." />
        {actionError ? <p className="mt-2 text-sm text-destructive">{actionError}</p> : null}
      </div>
      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <DataTable columns={columns} data={data ?? []} loading={isLoading} />
      )}
    </>
  );
}
