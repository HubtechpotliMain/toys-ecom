'use client';

import { PageHeader } from '@/components/page-header';
import {
  DashboardCustomersWidget,
  DashboardLowStockWidget,
  DashboardOrdersWidget,
  DashboardPendingOrdersWidget,
  DashboardProductsWidget,
  DashboardRecentOrdersWidget,
  DashboardRevenueWidget,
} from '@/components/dashboard/dashboard-widgets';

export default function DashboardPage() {
  return (
    <>
      <PageHeader title="Dashboard" description="Overview of your store performance" />

      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <DashboardRevenueWidget />
        <DashboardOrdersWidget />
        <DashboardCustomersWidget />
        <DashboardProductsWidget />
      </div>

      <div className="mb-8 grid gap-4 sm:grid-cols-2">
        <DashboardPendingOrdersWidget />
        <DashboardLowStockWidget />
      </div>

      <DashboardRecentOrdersWidget />
    </>
  );
}
