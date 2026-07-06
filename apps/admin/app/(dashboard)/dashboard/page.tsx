'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import { DollarSign, Package, ShoppingCart, Users, AlertTriangle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { StatsCard } from '@/components/stats-card';
import { DataTable } from '@/components/data-table';
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { dashboardApi, type OrderListItem } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { formatCurrency, formatDateTime } from '@/lib/utils';

const orderColumns: ColumnDef<OrderListItem>[] = [
  {
    accessorKey: 'orderNumber',
    header: 'Order',
    cell: ({ row }) => (
      <Link
        href={`/orders/${row.original.id}`}
        className="font-medium text-primary hover:underline"
      >
        {row.original.orderNumber}
      </Link>
    ),
  },
  { accessorKey: 'customerName', header: 'Customer' },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => <StatusBadge status={row.original.status} />,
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

export default function DashboardPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.dashboard.stats,
    queryFn: async () => {
      const res = await dashboardApi.getStats();
      return res.data!;
    },
  });

  if (isError) {
    return (
      <>
        <PageHeader title="Dashboard" description="Overview of your store performance" />
        <ErrorState onRetry={() => refetch()} />
      </>
    );
  }

  return (
    <>
      <PageHeader title="Dashboard" description="Overview of your store performance" />

      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatsCard
          title="Total Revenue"
          value={data ? formatCurrency(data.totalRevenue) : '—'}
          icon={DollarSign}
          loading={isLoading}
        />
        <StatsCard
          title="Total Orders"
          value={data?.totalOrders ?? '—'}
          icon={ShoppingCart}
          loading={isLoading}
        />
        <StatsCard
          title="Customers"
          value={data?.totalCustomers ?? '—'}
          icon={Users}
          loading={isLoading}
        />
        <StatsCard
          title="Products"
          value={data?.totalProducts ?? '—'}
          icon={Package}
          loading={isLoading}
        />
      </div>

      <div className="mb-8 grid gap-4 sm:grid-cols-2">
        <StatsCard
          title="Pending Orders"
          value={data?.pendingOrders ?? '—'}
          description="Awaiting fulfillment"
          icon={ShoppingCart}
          loading={isLoading}
        />
        <StatsCard
          title="Low Stock Items"
          value={data?.lowStockItems ?? '—'}
          description="Need restocking"
          icon={AlertTriangle}
          loading={isLoading}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Recent Orders</CardTitle>
        </CardHeader>
        <CardContent>
          <DataTable
            columns={orderColumns}
            data={data?.recentOrders ?? []}
            loading={isLoading}
            emptyMessage="No recent orders"
          />
        </CardContent>
      </Card>
    </>
  );
}
