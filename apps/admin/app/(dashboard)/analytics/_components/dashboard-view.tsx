'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { DollarSign, ShoppingCart, Users, Percent, RotateCcw, Package } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Button } from '@repo/ui/button';
import { PageHeader } from '@/components/page-header';
import { StatsCard } from '@/components/stats-card';
import { ErrorState } from '@/components/error-state';
import { analyticsPlatformApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { formatCurrency } from '@/lib/utils';

type DashboardPayload = {
  name: string;
  description?: string | null;
  kpis: {
    revenue: string;
    orders: number;
    customers: number;
    averageOrderValue: string;
    conversionRate: string;
    refundRate: string;
    returnRate: string;
    inventoryValue: string;
    repeatPurchaseRate: string;
    grossProfit: string;
    netProfit: string;
  };
  charts: Array<{ title?: string; metricKey: string; data: Array<{ date: string; value: number }> }>;
  sections: {
    topCategories?: Array<{ name: string; revenue: string; units: number }>;
    topProducts?: Array<{ name: string; revenue: string; units: number }>;
    topBrands?: Array<{ name: string; revenue: string; units: number }>;
    topCustomers?: Array<{ email: string; orderCount: number; lifetimeValue: string }>;
    slowMovers?: Array<{ name: string; units: number; revenue: string }>;
    mostViewed?: Array<{ name: string; views: number; addToCarts: number }>;
    highReturn?: Array<{ name: string; returns: number; purchases: number }>;
    acquisition?: Array<{ date: string; customers: number }>;
    periodCompare?: { revenueGrowthPct: string | null; orderGrowthPct: string | null };
  };
};

function RankList({
  title,
  rows,
  primary,
  secondary,
}: {
  title: string;
  rows?: Array<Record<string, unknown>>;
  primary: string;
  secondary: (r: Record<string, unknown>) => string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="space-y-2 text-sm">
          {(rows ?? []).map((r, i) => (
            <li key={`${String(r[primary])}-${i}`} className="flex justify-between gap-2 border-b py-1">
              <span className="truncate">{String(r[primary] ?? '—')}</span>
              <span className="shrink-0 font-medium">{secondary(r)}</span>
            </li>
          ))}
          {!rows?.length && <li className="text-muted-foreground">No data</li>}
        </ul>
      </CardContent>
    </Card>
  );
}

export function AnalyticsDashboardView({ slug, title }: { slug: string; title: string }) {
  const [days, setDays] = useState(30);
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: queryKeys.analyticsPlatform.dashboard(slug, days),
    queryFn: async () => {
      const res = await analyticsPlatformApi.dashboard(slug, days);
      return res.data as DashboardPayload;
    },
    retry: false,
    refetchOnWindowFocus: false,
    staleTime: 5 * 60_000,
  });

  if (isError) {
    return (
      <>
        <PageHeader title={title} />
        <ErrorState error={error} onRetry={() => refetch()} />
      </>
    );
  }

  const k = data?.kpis;

  return (
    <>
      <PageHeader
        title={title}
        description={data?.description ?? 'Configuration-driven business dashboard'}
        actions={
          <div className="flex gap-2">
            {[7, 30, 90].map((d) => (
              <Button key={d} size="sm" variant={days === d ? 'default' : 'outline'} onClick={() => setDays(d)}>
                {d}d
              </Button>
            ))}
          </div>
        }
      />

      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatsCard title="Revenue" value={k ? formatCurrency(k.revenue) : '—'} icon={DollarSign} loading={isLoading} />
        <StatsCard title="Orders" value={k?.orders ?? '—'} icon={ShoppingCart} loading={isLoading} />
        <StatsCard title="Customers" value={k?.customers ?? '—'} icon={Users} loading={isLoading} />
        <StatsCard title="AOV" value={k ? formatCurrency(k.averageOrderValue) : '—'} icon={DollarSign} loading={isLoading} />
        <StatsCard title="Conversion" value={k ? `${k.conversionRate}%` : '—'} icon={Percent} loading={isLoading} />
        <StatsCard title="Refund rate" value={k ? `${k.refundRate}%` : '—'} icon={RotateCcw} loading={isLoading} />
        <StatsCard title="Return rate" value={k ? `${k.returnRate}%` : '—'} icon={RotateCcw} loading={isLoading} />
        <StatsCard title="Inventory value" value={k ? formatCurrency(k.inventoryValue) : '—'} icon={Package} loading={isLoading} />
      </div>

      {data?.sections?.periodCompare && (
        <Card className="mb-8">
          <CardHeader>
            <CardTitle className="text-base">Period growth</CardTitle>
          </CardHeader>
          <CardContent className="flex gap-8 text-sm">
            <div>
              Revenue:{' '}
              <span className="font-semibold">
                {data.sections.periodCompare.revenueGrowthPct != null
                  ? `${data.sections.periodCompare.revenueGrowthPct}%`
                  : '—'}
              </span>
            </div>
            <div>
              Orders:{' '}
              <span className="font-semibold">
                {data.sections.periodCompare.orderGrowthPct != null
                  ? `${data.sections.periodCompare.orderGrowthPct}%`
                  : '—'}
              </span>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="mb-8 grid gap-4 lg:grid-cols-2">
        {(data?.charts ?? []).map((chart) => (
          <Card key={chart.metricKey + (chart.title ?? '')}>
            <CardHeader>
              <CardTitle className="text-base">{chart.title ?? chart.metricKey}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex h-40 items-end gap-0.5">
                {chart.data.slice(-30).map((p) => {
                  const max = Math.max(...chart.data.map((x) => x.value), 1);
                  const h = Math.max(4, Math.round((p.value / max) * 100));
                  return (
                    <div
                      key={p.date}
                      title={`${p.date}: ${p.value}`}
                      className="flex-1 rounded-t bg-primary/70"
                      style={{ height: `${h}%` }}
                    />
                  );
                })}
                {!chart.data.length && (
                  <p className="text-sm text-muted-foreground">No series data</p>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <RankList
          title="Top categories"
          rows={data?.sections?.topCategories as never}
          primary="name"
          secondary={(r) => formatCurrency(String(r.revenue ?? 0))}
        />
        <RankList
          title="Top brands"
          rows={data?.sections?.topBrands as never}
          primary="name"
          secondary={(r) => formatCurrency(String(r.revenue ?? 0))}
        />
        <RankList
          title="Top products"
          rows={data?.sections?.topProducts as never}
          primary="name"
          secondary={(r) => formatCurrency(String(r.revenue ?? 0))}
        />
        <RankList
          title="Top customers"
          rows={data?.sections?.topCustomers as never}
          primary="email"
          secondary={(r) => formatCurrency(String(r.lifetimeValue ?? 0))}
        />
        <RankList
          title="Most viewed"
          rows={data?.sections?.mostViewed as never}
          primary="name"
          secondary={(r) => `${r.views} views`}
        />
        <RankList
          title="Slow movers"
          rows={data?.sections?.slowMovers as never}
          primary="name"
          secondary={(r) => `${r.units} units`}
        />
        <RankList
          title="High returns"
          rows={data?.sections?.highReturn as never}
          primary="name"
          secondary={(r) => `${r.returns} returns`}
        />
      </div>
    </>
  );
}
