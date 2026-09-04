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
import { useAdminPermissions } from '@/lib/permissions';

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

/**
 * The dashboard is assembled from what the operator can actually see.
 *
 * Every widget below calls an endpoint with its own permission. Rendering all
 * of them for everyone meant a reviewer's dashboard was mostly cards that
 * resolved to a 403 — the first thing they saw each morning was a wall of
 * errors for things they were never meant to open. Each block is now gated on
 * the permission its own data needs, and rows collapse when nothing in them
 * survives, so the page reads as if it were designed for that role.
 */
export default function DashboardPage() {
  const { can } = useAdminPermissions();

  const showRevenue = can('analytics:read');
  const showOrders = can('orders:read');
  const showCustomers = can('customers:read');
  const showProducts = can('plm:read');
  const showInventory = can('inventory:read');

  const kpis = [
    showRevenue && <DashboardRevenueWidget key="revenue" />,
    showOrders && <DashboardOrdersWidget key="orders" />,
    showCustomers && <DashboardCustomersWidget key="customers" />,
    showProducts && <DashboardProductsWidget key="products" />,
  ].filter(Boolean);

  const sideWidgets = [
    showOrders && <DashboardPendingOrdersWidget key="pending" />,
    showInventory && <DashboardLowStockWidget key="low-stock" />,
  ].filter(Boolean);

  const quickActions = [
    can('plm:write') && (
      <QuickActionTile key="product" href="/products/new" label="Add Product" icon={Plus} />
    ),
    can('catalog:write') && (
      <QuickActionTile key="brand" href="/brands/new" label="Add Brand" icon={Tag} />
    ),
    can('catalog:write') && (
      <QuickActionTile
        key="category"
        href="/categories/new"
        label="Add Category"
        icon={FolderTree}
      />
    ),
  ].filter(Boolean);

  return (
    <>
      <PageHeader title="Dashboard" description="Overview of your store performance" />

      {kpis.length > 0 && (
        <div
          className="mb-6 grid gap-4"
          style={{ gridTemplateColumns: `repeat(${kpis.length}, minmax(0, 1fr))` }}
        >
          {kpis}
        </div>
      )}

      {/* Chart carries the trend; the operational counters sit beside it so the
          fold shows performance and today's work at the same time. */}
      {(showRevenue || sideWidgets.length > 0) && (
        <div className="mb-6 grid gap-4 grid-cols-3">
          {showRevenue && (
            <div className={sideWidgets.length ? 'col-span-2' : 'col-span-3'}>
              <RevenueChartPanel />
            </div>
          )}
          {sideWidgets.length > 0 && (
            <div className="grid content-start gap-4">{sideWidgets}</div>
          )}
        </div>
      )}

      {showOrders && (
        <div className="mb-6">
          <DashboardRecentOrdersWidget />
        </div>
      )}

      {quickActions.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Quick actions
          </h2>
          <div
            className="grid gap-3"
            style={{ gridTemplateColumns: `repeat(${quickActions.length}, minmax(0, 1fr))` }}
          >
            {quickActions}
          </div>
        </section>
      )}
    </>
  );
}
