'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { FolderTree, Plus, Tag } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { SimpleAreaChart } from '@repo/ui/charts';
import { PageHeader } from '@/components/page-header';
import { QuickActionTile } from '@/components/quick-action-tile';
import {
  DashboardCustomersWidget,
  DashboardLowStockWidget,
  DashboardOrdersWidget,
  DashboardPendingOrdersWidget,
  DashboardProductsWidget,
  DashboardRecentOrdersWidget,
  DashboardRevenueWidget,
} from '@/components/dashboard/dashboard-widgets';
import { useDashboardStats } from '@/lib/hooks/use-dashboard';
import { formatCurrency } from '@/lib/utils';

function RevenueChartPanel() {
  const { data, isLoading, isError, refetch } = useDashboardStats();

  const chartData = useMemo(
    () =>
      (data?.revenueChart ?? []).map((row) => ({
        date: row.date,
        revenue: Number(row.revenue) || 0,
      })),
    [data?.revenueChart],
  );

  return (
    <Card className="h-full">
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <div>
          <CardTitle className="text-base font-semibold">Revenue</CardTitle>
          {data?.totalRevenue != null && (
            <p className="mt-1 text-sm text-muted-foreground">
              Total {formatCurrency(data.totalRevenue)}
            </p>
          )}
        </div>
        <Link
          href="/analytics/sales"
          className="text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          Sales analytics →
        </Link>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex h-[300px] items-center justify-center text-sm text-muted-foreground">
            Loading chart…
          </div>
        ) : isError ? (
          <div className="flex h-[200px] flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
            <p>Could not load revenue chart.</p>
            <button type="button" className="underline" onClick={() => void refetch()}>
              Retry
            </button>
          </div>
        ) : chartData.length ? (
          <SimpleAreaChart data={chartData} dataKey="revenue" xKey="date" />
        ) : (
          <p className="py-16 text-center text-sm text-muted-foreground">No revenue data yet</p>
        )}
      </CardContent>
    </Card>
  );
}

export default function DashboardPage() {
  return (
    <>
      <PageHeader title="Dashboard" description="Overview of your store performance" />

      <div className="mb-6 grid gap-4 grid-cols-4">
        <DashboardRevenueWidget />
        <DashboardOrdersWidget />
        <DashboardCustomersWidget />
        <DashboardProductsWidget />
      </div>

      {/* Chart carries the trend; the two operational counters sit beside it so
          the fold shows performance and today's work at the same time. */}
      <div className="mb-6 grid gap-4 grid-cols-3">
        <div className="col-span-2">
          <RevenueChartPanel />
        </div>
        <div className="grid content-start gap-4">
          <DashboardPendingOrdersWidget />
          <DashboardLowStockWidget />
        </div>
      </div>

      <div className="mb-6">
        <DashboardRecentOrdersWidget />
      </div>

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Quick actions
        </h2>
        <div className="grid gap-3 grid-cols-3">
          <QuickActionTile href="/products/new" label="Add Product" icon={Plus} />
          <QuickActionTile href="/brands/new" label="Add Brand" icon={Tag} />
          <QuickActionTile href="/categories/new" label="Add Category" icon={FolderTree} />
        </div>
      </section>
    </>
  );
}
