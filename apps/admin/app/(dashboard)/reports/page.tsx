'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { DollarSign, ShoppingCart, TrendingUp, Users } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { StatsCard } from '@/components/stats-card';
import { ErrorState } from '@/components/error-state';
import { reportsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { formatCurrency } from '@/lib/utils';

const ranges = [
  { label: '7 days', value: '7d' },
  { label: '30 days', value: '30d' },
  { label: '90 days', value: '90d' },
  { label: '1 year', value: '1y' },
];

export default function ReportsPage() {
  const [range, setRange] = useState('30d');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.reports.summary(range),
    queryFn: async () => {
      const res = await reportsApi.getSummary(range);
      return res.data as {
        revenue: string;
        orders: number;
        averageOrderValue: string;
        newCustomers: number;
        topProducts: { name: string; revenue: string; units: number }[];
      } | null;
    },
  });

  return (
    <>
      <PageHeader
        title="Classic Reports"
        description="Quick sales snapshot. For custom, saved, and exportable reports, use the Report Builder."
        actions={
          <div className="flex gap-2">
            {ranges.map((r) => (
              <button
                key={r.value}
                onClick={() => setRange(r.value)}
                className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                  range === r.value
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-muted-foreground hover:bg-muted/80'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        }
      />

      <p className="mb-6 text-sm text-muted-foreground">
        Looking for filters, grouping, saved reports, or CSV export?{' '}
        <Link href="/analytics/reports" className="font-medium text-primary underline underline-offset-2">
          Open the Report Builder
        </Link>
        .
      </p>

      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <>
          <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatsCard
              title="Revenue"
              value={data ? formatCurrency(data.revenue) : '—'}
              icon={DollarSign}
              loading={isLoading}
            />
            <StatsCard
              title="Orders"
              value={data?.orders ?? '—'}
              icon={ShoppingCart}
              loading={isLoading}
            />
            <StatsCard
              title="Avg. Order Value"
              value={data ? formatCurrency(data.averageOrderValue) : '—'}
              icon={TrendingUp}
              loading={isLoading}
            />
            <StatsCard
              title="New Customers"
              value={data?.newCustomers ?? '—'}
              icon={Users}
              loading={isLoading}
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Top Products</CardTitle>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="animate-pulse h-32 rounded bg-muted" />
              ) : data?.topProducts?.length ? (
                <div className="space-y-3">
                  {data.topProducts.map((p, i) => (
                    <div key={i} className="flex items-center justify-between border-b pb-3 last:border-0">
                      <div>
                        <p className="font-medium">{p.name}</p>
                        <p className="text-sm text-muted-foreground">{p.units} units sold</p>
                      </div>
                      <p className="font-medium">{formatCurrency(p.revenue)}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-muted-foreground">No data for this period.</p>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </>
  );
}
