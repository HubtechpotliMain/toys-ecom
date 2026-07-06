'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { bannersApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

interface BannerRow {
  id: string;
  title: string;
  imageUrl: string;
  sortOrder: number;
  isActive: boolean;
}

const columns: ColumnDef<BannerRow>[] = [
  { accessorKey: 'title', header: 'Title' },
  { accessorKey: 'sortOrder', header: 'Order' },
  {
    accessorKey: 'isActive',
    header: 'Status',
    cell: ({ row }) => (
      <StatusBadge status={row.original.isActive ? 'active' : 'inactive'} />
    ),
  },
];

export default function BannersPage() {
  const [search, setSearch] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.banners.list({ q: search }),
    queryFn: async () => {
      const res = await bannersApi.list({ q: search || undefined, limit: 50 });
      return (res.data ?? []) as BannerRow[];
    },
  });

  return (
    <>
      <PageHeader title="Banners" description="Manage homepage and promotional banners" />
      <div className="mb-6">
        <SearchInput value={search} onChange={setSearch} placeholder="Search banners..." />
      </div>
      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <DataTable columns={columns} data={data ?? []} loading={isLoading} />
      )}
    </>
  );
}
