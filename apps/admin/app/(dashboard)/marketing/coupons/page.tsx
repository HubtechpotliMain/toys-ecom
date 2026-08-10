'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Button } from '@repo/ui/button';
import { Badge } from '@repo/ui/badge';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { marketingApi } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';
import { formatDate } from '@/lib/utils';
import { toast } from 'sonner';

interface CouponRow {
  id: string;
  code: string;
  name: string | null;
  type: string;
  category: string;
  value: string;
  usageCount: number;
  usageLimit: number | null;
  isActive: boolean;
  isStackable: boolean;
  expiresAt: string | null;
}

const columns: ColumnDef<CouponRow>[] = [
  { accessorKey: 'code', header: 'Code' },
  {
    accessorKey: 'type',
    header: 'Type',
    cell: ({ row }) => (
      <Badge variant="outline">{row.original.type}</Badge>
    ),
  },
  {
    accessorKey: 'category',
    header: 'Category',
    cell: ({ row }) => (
      <Badge variant="secondary">{row.original.category}</Badge>
    ),
  },
  { accessorKey: 'value', header: 'Value' },
  {
    accessorKey: 'usageCount',
    header: 'Used',
    cell: ({ row }) => `${row.original.usageCount}${row.original.usageLimit ? ` / ${row.original.usageLimit}` : ''}`,
  },
  {
    accessorKey: 'isStackable',
    header: 'Stackable',
    cell: ({ row }) => (row.original.isStackable ? 'Yes' : 'No'),
  },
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

export default function MarketingCouponsPage() {
  const [search, setSearch] = useState('');
  const qc = useQueryClient();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.marketing.coupons.list({ q: search }),
    queryFn: async () => {
      const res = await marketingApi.listCoupons({ q: search || undefined, limit: 50 });
      return (res.data ?? []) as CouponRow[];
    },
    retry: false,
    refetchOnWindowFocus: false,
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      marketingApi.updateCoupon(id, { isActive: !isActive }),
    onSuccess: (_, { isActive }) => {
      qc.invalidateQueries({ queryKey: queryKeys.marketing.coupons.all });
      toast.success(isActive ? 'Coupon deactivated' : 'Coupon activated');
    },
    onError: (err: unknown) => {
      toast.error(`Failed to update coupon — ${getQueryErrorMessage(err)}`);
    },
  });

  return (
    <>
      <PageHeader
        title="Coupons"
        description="Manage discount codes with rules, applicability, and stacking"
        actions={
          <Button disabled title="Create form coming soon">
            Create Coupon
          </Button>
        }
      />
      <div className="mb-6">
        <SearchInput value={search} onChange={setSearch} placeholder="Search coupons..." />
      </div>
      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <DataTable
          columns={[
            ...columns,
            {
              id: 'actions',
              header: '',
              cell: ({ row }) => (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => toggleMutation.mutate({ id: row.original.id, isActive: row.original.isActive })}
                >
                  {row.original.isActive ? 'Deactivate' : 'Activate'}
                </Button>
              ),
            },
          ]}
          data={data ?? []}
          loading={isLoading}
        />
      )}
    </>
  );
}
