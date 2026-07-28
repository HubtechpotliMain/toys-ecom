'use client';

import { dashboardApi, type DashboardStats, type OrderListItem } from '../api';
import { queryKeys } from '../query-keys';
import { useApi } from './use-api';
import { apiClient } from '../api-client';

export type DashboardWidget =
  | 'revenue'
  | 'orders'
  | 'customers'
  | 'products'
  | 'pending-orders'
  | 'low-stock'
  | 'recent-orders';

const WIDGET_PATHS: Record<DashboardWidget, string> = {
  revenue: '/dashboard/widgets/revenue',
  orders: '/dashboard/widgets/orders',
  customers: '/dashboard/widgets/customers',
  products: '/dashboard/widgets/products',
  'pending-orders': '/dashboard/widgets/pending-orders',
  'low-stock': '/dashboard/widgets/low-stock',
  'recent-orders': '/dashboard/widgets/recent-orders',
};

export type DashboardWidgetData = {
  revenue: { totalRevenue: string };
  orders: { totalOrders: number };
  customers: { totalCustomers: number };
  products: { totalProducts: number };
  'pending-orders': { pendingOrders: number };
  'low-stock': { lowStockItems: number };
  'recent-orders': { recentOrders: OrderListItem[] };
};

/** Independent dashboard widget query — one failure never blocks siblings. */
export function useDashboardWidget<W extends DashboardWidget>(widget: W) {
  return useApi<DashboardWidgetData[W]>({
    queryKey: queryKeys.dashboard.widget(widget),
    queryFn: async ({ signal }) => {
      const res = await apiClient.get<DashboardWidgetData[W]>(WIDGET_PATHS[widget], undefined, {
        signal,
      });
      if (!res.success || res.data == null) {
        throw new Error(res.error?.message ?? 'Failed to load widget');
      }
      return res.data;
    },
    staleTime: 30_000,
    gcTime: 5 * 60_000,
  });
}

/** Legacy full-stats query — kept for pages that still need aggregated data. */
export function useDashboardStats() {
  return useApi<DashboardStats>({
    queryKey: queryKeys.dashboard.stats,
    queryFn: async ({ signal }) => {
      const res = await dashboardApi.getStats({ signal });
      if (!res.success || res.data == null) {
        throw new Error(res.error?.message ?? 'Failed to load dashboard');
      }
      return res.data;
    },
  });
}
