'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Eye, MousePointer, ShoppingCart, TrendingUp, Heart, DollarSign } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Button } from '@repo/ui/button';
import { SimpleLineChart } from '@repo/ui/charts';
import { PageHeader } from '@/components/page-header';
import { StatsCard } from '@/components/stats-card';
import { ErrorState } from '@/components/error-state';
import { DataTable } from '@/components/data-table';
import { plmApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import type { ColumnDef } from '@tanstack/react-table';
import type { ProductAnalyticsDashboard } from '@repo/types';

const LEADERBOARDS = [
  'top_selling',
  'top_viewed',
  'least_performing',
  'missing_seo',
  'missing_images',
  'never_purchased',
] as const;

interface LeaderboardRow {
  productId: string;
  name: string;
  slug: string;
  metricValue: number;
}

export default function ProductAnalyticsPage() {
  const [period, setPeriod] = useState('month');
  const [leaderboard, setLeaderboard] = useState<string>('top_selling');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.plm.analytics({ period }),
    queryFn: async () => {
      const res = await plmApi.analyticsDashboard({ period });
      return res.data as ProductAnalyticsDashboard;
    },
  });

  const { data: board, isLoading: boardLoading } = useQuery({
    queryKey: queryKeys.plm.leaderboard(leaderboard, { period }),
    queryFn: async () => {
      const res = await plmApi.analyticsLeaderboard(leaderboard, { period, limit: 20 });
      return res.data as { items: LeaderboardRow[] };
    },
  });

  const columns: ColumnDef<LeaderboardRow>[] = [
    { accessorKey: 'name', header: 'Product' },
    { accessorKey: 'slug', header: 'Slug' },
    { accessorKey: 'metricValue', header: 'Score' },
  ];

  if (isError) {
    return (
      <>
        <PageHeader title="Product Analytics" description="Enterprise product intelligence" />
        <ErrorState onRetry={() => refetch()} />
      </>
    );
  }

  const kpis = data?.kpis;

  return (
    <>
      <PageHeader title="Product Analytics" description="Views, conversion, revenue, and product performance" />

      <div className="mb-4 flex flex-wrap gap-2">
        {(['day', 'week', 'month', 'year'] as const).map((p) => (
          <Button key={p} variant={period === p ? 'default' : 'outline'} size="sm" onClick={() => setPeriod(p)}>
            {p.charAt(0).toUpperCase() + p.slice(1)}
          </Button>
        ))}
      </div>

      <div className="mb-6 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
        <StatsCard title="Total views" value={kpis?.totalViews ?? '—'} icon={Eye} loading={isLoading} />
        <StatsCard title="Conversion rate" value={kpis ? `${(kpis.conversionRate * 100).toFixed(1)}%` : '—'} icon={TrendingUp} loading={isLoading} />
        <StatsCard title="Add to cart rate" value={kpis ? `${(kpis.addToCartRate * 100).toFixed(1)}%` : '—'} icon={ShoppingCart} loading={isLoading} />
        <StatsCard title="Revenue" value={kpis ? `₹${kpis.revenue}` : '—'} icon={DollarSign} loading={isLoading} />
      </div>

      <div className="mb-6 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
        <StatsCard title="Unique visitors" value={kpis?.uniqueVisitors ?? '—'} icon={MousePointer} loading={isLoading} />
        <StatsCard title="Wishlist adds" value={kpis?.wishlistCount ?? '—'} icon={Heart} loading={isLoading} />
        <StatsCard title="Purchases" value={kpis?.purchaseCount ?? '—'} icon={ShoppingCart} loading={isLoading} />
        <StatsCard title="AOV" value={kpis ? `₹${kpis.averageOrderValue}` : '—'} icon={DollarSign} loading={isLoading} />
      </div>

      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <Card className="border-white/10 bg-white/5 backdrop-blur-md dark:bg-white/5">
          <CardHeader><CardTitle>Revenue trend</CardTitle></CardHeader>
          <CardContent>
            {data?.revenueTrend?.length ? (
              <SimpleLineChart data={data.revenueTrend.map((p) => ({ name: p.date, value: p.value }))} dataKey="value" xKey="name" />
            ) : (
              <p className="text-sm text-muted-foreground">No revenue data for this period.</p>
            )}
          </CardContent>
        </Card>
        <Card className="border-white/10 bg-white/5 backdrop-blur-md dark:bg-white/5">
          <CardHeader><CardTitle>Views trend</CardTitle></CardHeader>
          <CardContent>
            {data?.viewsTrend?.length ? (
              <SimpleLineChart data={data.viewsTrend.map((p) => ({ name: p.date, value: p.value }))} dataKey="value" xKey="name" />
            ) : (
              <p className="text-sm text-muted-foreground">No view data for this period.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="border-white/10 bg-white/5 backdrop-blur-md">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Leaderboards</CardTitle>
          <div className="flex flex-wrap gap-2">
            {LEADERBOARDS.map((lb) => (
              <Button key={lb} size="sm" variant={leaderboard === lb ? 'default' : 'outline'} onClick={() => setLeaderboard(lb)}>
                {lb.replace(/_/g, ' ')}
              </Button>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          <DataTable columns={columns} data={board?.items ?? []} loading={boardLoading} />
        </CardContent>
      </Card>
    </>
  );
}
