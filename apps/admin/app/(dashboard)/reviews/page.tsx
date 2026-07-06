'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { reviewsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { formatDate } from '@/lib/utils';

interface ReviewRow {
  id: string;
  productName: string;
  customerName: string;
  rating: number;
  title: string | null;
  status: string;
  createdAt: string;
}

const columns: ColumnDef<ReviewRow>[] = [
  { accessorKey: 'productName', header: 'Product' },
  { accessorKey: 'customerName', header: 'Customer' },
  { accessorKey: 'rating', header: 'Rating' },
  { accessorKey: 'title', header: 'Title' },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => <StatusBadge status={row.original.status} />,
  },
  {
    accessorKey: 'createdAt',
    header: 'Date',
    cell: ({ row }) => formatDate(row.original.createdAt),
  },
];

export default function ReviewsPage() {
  const [search, setSearch] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.reviews.list({ q: search }),
    queryFn: async () => {
      const res = await reviewsApi.list({ q: search || undefined, limit: 50 });
      return (res.data ?? []) as ReviewRow[];
    },
  });

  return (
    <>
      <PageHeader title="Reviews" description="Moderate customer product reviews" />
      <div className="mb-6">
        <SearchInput value={search} onChange={setSearch} placeholder="Search reviews..." />
      </div>
      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <DataTable columns={columns} data={data ?? []} loading={isLoading} />
      )}
    </>
  );
}
