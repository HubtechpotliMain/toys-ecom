'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { refundsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { formatDateTime } from '@/lib/utils';

interface RefundRow {
  id: string;
  orderNumber?: string;
  orderId?: string;
  amount?: string;
  status?: string;
  reason?: string | null;
  createdAt?: string;
}

const columns: ColumnDef<RefundRow>[] = [
  {
    accessorKey: 'id',
    header: 'Refund',
    cell: ({ row }) => (
      <span className="font-mono text-xs">{row.original.id.slice(0, 8)}…</span>
    ),
  },
  {
    accessorKey: 'orderNumber',
    header: 'Order',
    cell: ({ row }) =>
      row.original.orderId ? (
        <Link href={`/orders/${row.original.orderId}`} className="text-primary hover:underline">
          {row.original.orderNumber ?? row.original.orderId.slice(0, 8)}
        </Link>
      ) : (
        row.original.orderNumber ?? '—'
      ),
  },
  {
    accessorKey: 'amount',
    header: 'Amount',
    cell: ({ row }) => row.original.amount ?? '—',
  },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) =>
      row.original.status ? <StatusBadge status={row.original.status} /> : '—',
  },
  { accessorKey: 'reason', header: 'Reason', cell: ({ row }) => row.original.reason ?? '—' },
  {
    accessorKey: 'createdAt',
    header: 'Created',
    cell: ({ row }) => (row.original.createdAt ? formatDateTime(row.original.createdAt) : '—'),
  },
];

export default function OrdersRefundsPage() {
  const [search, setSearch] = useState('');

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: queryKeys.refunds.list({ q: search }),
    queryFn: async () => {
      const res = await refundsApi.list({ q: search || undefined, limit: 50 });
      const payload = res.data as RefundRow[] | { data: RefundRow[] } | undefined;
      if (Array.isArray(payload)) return payload;
      if (payload && Array.isArray(payload.data)) return payload.data;
      return [];
    },
  });

  return (
    <>
      <PageHeader
        title="Refunds"
        description="Payment refunds issued against orders and return workflows"
      />
      <div className="mb-6">
        <SearchInput value={search} onChange={setSearch} placeholder="Search refunds…" />
      </div>
      {isError ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : (
        <>
          <DataTable columns={columns} data={data ?? []} loading={isLoading} />
          {!isLoading && (data?.length ?? 0) === 0 ? (
            <Card className="mt-4">
              <CardHeader>
                <CardTitle className="text-base">No refunds yet</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">
                Refunds are typically created from{' '}
                <Link href="/returns" className="text-primary hover:underline">
                  Returns
                </Link>{' '}
                or order detail actions.
              </CardContent>
            </Card>
          ) : null}
        </>
      )}
    </>
  );
}
