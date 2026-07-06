'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { ordersApi, type OrderListItem } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { formatCurrency, formatDateTime } from '@/lib/utils';

const columns: ColumnDef<OrderListItem>[] = [
  {
    accessorKey: 'orderNumber',
    header: 'Order #',
    cell: ({ row }) => (
      <Link href={`/orders/${row.original.id}`} className="font-medium text-primary hover:underline">
        {row.original.orderNumber}
      </Link>
    ),
  },
  { accessorKey: 'customerName', header: 'Customer' },
  { accessorKey: 'customerEmail', header: 'Email' },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => <StatusBadge status={row.original.status} />,
  },
  {
    accessorKey: 'paymentStatus',
    header: 'Payment',
    cell: ({ row }) => <StatusBadge status={row.original.paymentStatus} />,
  },
  {
    accessorKey: 'totalAmount',
    header: 'Total',
    cell: ({ row }) => formatCurrency(row.original.totalAmount),
  },
  {
    accessorKey: 'createdAt',
    header: 'Date',
    cell: ({ row }) => formatDateTime(row.original.createdAt),
  },
];

export default function OrdersPage() {
  const [search, setSearch] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.orders.list({ q: search }),
    queryFn: async () => {
      const res = await ordersApi.list({ q: search || undefined, limit: 50 });
      return res.data ?? [];
    },
  });

  return (
    <>
      <PageHeader title="Orders" description="Manage customer orders and fulfillment" />
      <div className="mb-6">
        <SearchInput value={search} onChange={setSearch} placeholder="Search orders..." />
      </div>
      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <DataTable columns={columns} data={data ?? []} loading={isLoading} />
      )}
    </>
  );
}
