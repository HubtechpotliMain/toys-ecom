'use client';

import { DollarSign, Package, ShoppingCart, Users, AlertTriangle } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { StatsCard } from '@/components/stats-card';
import { DataTable } from '@/components/data-table';
import { StatusBadge } from '@/components/status-badge';
import { WidgetShell } from '@/components/widgets/widget-shell';
import { WidgetErrorBoundary } from '@/components/widgets/widget-error-boundary';
import { StatCardSkeleton, TableSkeleton } from '@/components/skeletons';
import { useDashboardWidget } from '@/lib/hooks/use-dashboard';
import type { DashboardWidgetData } from '@/lib/hooks/use-dashboard';
import { formatCurrency, formatDateTime } from '@/lib/utils';
import type { OrderListItem } from '@/lib/api';

function StatWidget<W extends 'revenue' | 'orders' | 'customers' | 'products' | 'pending-orders' | 'low-stock'>({
  name,
  widget,
  title,
  icon,
  format,
  description,
  pickValue,
}: {
  name: string;
  widget: W;
  title: string;
  icon: LucideIcon;
  format?: (value: unknown) => string | number;
  description?: string;
  pickValue: (data: DashboardWidgetData[W] | undefined) => unknown;
}) {
  const { data, isLoading, isError, error, refetch } = useDashboardWidget(widget);
  const rawValue = pickValue(data);
  const value: string | number = rawValue != null ? (format ? format(rawValue) : (rawValue as string | number)) : '—';

  return (
    <WidgetErrorBoundary name={name} onReset={() => void refetch()}>
      <WidgetShell
        loading={isLoading}
        error={isError ? error : undefined}
        onRetry={() => void refetch()}
        skeleton={<StatCardSkeleton />}
        variant="inline"
      >
        <StatsCard title={title} value={value} icon={icon} description={description} />
      </WidgetShell>
    </WidgetErrorBoundary>
  );
}

const orderColumns: ColumnDef<OrderListItem>[] = [
  {
    accessorKey: 'orderNumber',
    header: 'Order',
    cell: ({ row }) => (
      <Link href={`/orders/${row.original.id}`} className="font-medium text-primary hover:underline">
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

export function DashboardRevenueWidget() {
  return (
    <StatWidget
      name="Revenue"
      widget="revenue"
      title="Total Revenue"
      icon={DollarSign}
      pickValue={(d) => d?.totalRevenue}
      format={(v) => formatCurrency(String(v))}
    />
  );
}

export function DashboardOrdersWidget() {
  return (
    <StatWidget
      name="Orders"
      widget="orders"
      title="Total Orders"
      icon={ShoppingCart}
      pickValue={(d) => d?.totalOrders}
    />
  );
}

export function DashboardCustomersWidget() {
  return (
    <StatWidget
      name="Customers"
      widget="customers"
      title="Customers"
      icon={Users}
      pickValue={(d) => d?.totalCustomers}
    />
  );
}

export function DashboardProductsWidget() {
  return (
    <StatWidget
      name="Products"
      widget="products"
      title="Products"
      icon={Package}
      pickValue={(d) => d?.totalProducts}
    />
  );
}

export function DashboardPendingOrdersWidget() {
  return (
    <StatWidget
      name="Pending Orders"
      widget="pending-orders"
      title="Pending Orders"
      icon={ShoppingCart}
      description="Awaiting fulfillment"
      pickValue={(d) => d?.pendingOrders}
    />
  );
}

export function DashboardLowStockWidget() {
  return (
    <StatWidget
      name="Low Stock"
      widget="low-stock"
      title="Low Stock Items"
      icon={AlertTriangle}
      description="Need restocking"
      pickValue={(d) => d?.lowStockItems}
    />
  );
}

export function DashboardRecentOrdersWidget() {
  const { data, isLoading, isError, error, refetch } = useDashboardWidget('recent-orders');
  const orders = data?.recentOrders ?? [];

  return (
    <WidgetErrorBoundary name="Recent Orders" onReset={() => void refetch()}>
      <WidgetShell
        loading={isLoading}
        error={isError ? error : undefined}
        onRetry={() => void refetch()}
        isEmpty={!isLoading && !isError && orders.length === 0}
        emptyTitle="No recent orders"
        emptyDescription="Orders will appear here as customers check out."
        skeleton={
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Recent Orders</CardTitle>
            </CardHeader>
            <CardContent>
              <TableSkeleton rows={6} />
            </CardContent>
          </Card>
        }
      >
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Recent Orders</CardTitle>
          </CardHeader>
          <CardContent>
            <DataTable columns={orderColumns} data={orders} emptyMessage="No recent orders" />
          </CardContent>
        </Card>
      </WidgetShell>
    </WidgetErrorBoundary>
  );
}
