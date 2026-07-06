'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { couponsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { formatDate } from '@/lib/utils';

interface CouponRow {
  id: string;
  code: string;
  discountType: string;
  discountValue: string;
  usageCount: number;
  usageLimit: number | null;
  isActive: boolean;
  expiresAt: string | null;
}

const columns: ColumnDef<CouponRow>[] = [
  { accessorKey: 'code', header: 'Code' },
  { accessorKey: 'discountType', header: 'Type' },
  { accessorKey: 'discountValue', header: 'Value' },
  { accessorKey: 'usageCount', header: 'Used' },
  {
    accessorKey: 'isActive',
    header: 'Status',
    cell: ({ row }) => (
      <StatusBadge status={row.original.isActive ? 'active' : 'inactive'} />
    ),
  },
  {
    accessorKey: 'expiresAt',
    header: 'Expires',
    cell: ({ row }) => (row.original.expiresAt ? formatDate(row.original.expiresAt) : '—'),
  },
];

export default function CouponsPage() {
  const [search, setSearch] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.coupons.list({ q: search }),
    queryFn: async () => {
      const res = await couponsApi.list({ q: search || undefined, limit: 50 });
      return (res.data ?? []) as CouponRow[];
    },
  });

  return (
    <>
      <PageHeader title="Coupons" description="Manage discount codes and promotions" />
      <div className="mb-6">
        <SearchInput value={search} onChange={setSearch} placeholder="Search coupons..." />
      </div>
      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <DataTable columns={columns} data={data ?? []} loading={isLoading} />
      )}
    </>
  );
}
