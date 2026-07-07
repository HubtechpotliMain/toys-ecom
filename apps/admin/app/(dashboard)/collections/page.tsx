'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@repo/ui/button';
import { collectionsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

interface CollectionRow {
  id: string;
  name: string;
  slug: string;
  productCount: number;
  isActive: boolean;
}

const columns: ColumnDef<CollectionRow>[] = [
  {
    accessorKey: 'name',
    header: 'Collection',
    cell: ({ row }) => (
      <Link href={`/collections/${row.original.id}`} className="font-medium hover:underline">
        {row.original.name}
      </Link>
    ),
  },
  { accessorKey: 'slug', header: 'Slug' },
  { accessorKey: 'productCount', header: 'Products' },
  {
    accessorKey: 'isActive',
    header: 'Status',
    cell: ({ row }) => (
      <StatusBadge status={row.original.isActive ? 'active' : 'inactive'} />
    ),
  },
];

export default function CollectionsPage() {
  const [search, setSearch] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.collections.list({ q: search }),
    queryFn: async () => {
      const res = await collectionsApi.list({ q: search || undefined, limit: 50 });
      return (res.data ?? []) as CollectionRow[];
    },
  });

  return (
    <>
      <PageHeader
        title="Collections"
        description="Curate product collections for the storefront"
        actions={
          <Button asChild>
            <Link href="/collections/new">New collection</Link>
          </Button>
        }
      />
      <div className="mb-6">
        <SearchInput value={search} onChange={setSearch} placeholder="Search collections..." />
      </div>
      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <DataTable columns={columns} data={data ?? []} loading={isLoading} />
      )}
    </>
  );
}
