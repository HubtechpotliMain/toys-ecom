'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, FileText, LineChart, Activity } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { analyticsPlatformApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

const links = [
  { href: '/analytics/executive', title: 'Executive', desc: 'C-level KPIs', icon: BarChart3 },
  { href: '/analytics/sales', title: 'Sales', desc: 'Revenue & orders', icon: LineChart },
  { href: '/analytics/customers', title: 'Customers', desc: 'Acquisition & retention', icon: Activity },
  { href: '/analytics/products', title: 'Products', desc: 'Views, carts, movers', icon: BarChart3 },
  { href: '/analytics/reports', title: 'Report Builder', desc: 'Saved & scheduled', icon: FileText },
  { href: '/analytics/forecasts', title: 'Forecasts', desc: 'Revenue & demand', icon: LineChart },
  { href: '/analytics/insights', title: 'AI Insights', desc: 'Summaries & recommendations', icon: Activity },
  { href: '/analytics/alerts', title: 'Alerts', desc: 'KPI monitors', icon: Activity },
  { href: '/analytics/performance', title: 'Performance', desc: 'Aggregation & cache', icon: Activity },
  { href: '/analytics/exports', title: 'Export Center', desc: 'CSV jobs', icon: FileText },
];

export default function AnalyticsHubPage() {
  const { data, isError, error, refetch, isLoading } = useQuery({
    queryKey: queryKeys.analyticsPlatform.overview(7),
    queryFn: async () => {
      const res = await analyticsPlatformApi.overview(7);
      return res.data as {
        eventsLastPeriod: number;
        unprocessed: number;
        topEvents: Array<{ eventName: string; count: number }>;
        bySource: Array<{ sourceModule: string; count: number }>;
      };
    },
  });

  if (isError) {
    return (
      <>
        <PageHeader title="Analytics" description="Enterprise Analytics & BI Platform" />
        <ErrorState error={error} onRetry={() => refetch()} />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Analytics"
        description="Central event pipeline, dashboards, reports, and forecasts"
      />

      <div className="mb-8 grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Events (7d)</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">
            {isLoading ? '—' : (data?.eventsLastPeriod ?? 0)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Unprocessed</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">
            {isLoading ? '—' : (data?.unprocessed ?? 0)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Sources</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">
            {isLoading ? '—' : (data?.bySource?.length ?? 0)}
          </CardContent>
        </Card>
      </div>

      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {links.map((l) => (
          <Link key={l.href} href={l.href} className="block transition-opacity hover:opacity-90">
            <Card className="h-full">
              <CardHeader className="flex flex-row items-center gap-3 space-y-0">
                <l.icon className="h-5 w-5 text-primary" />
                <div>
                  <CardTitle className="text-base">{l.title}</CardTitle>
                  <p className="text-sm text-muted-foreground">{l.desc}</p>
                </div>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Top events</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {(data?.topEvents ?? []).map((e) => (
                <li key={e.eventName} className="flex justify-between border-b py-1">
                  <span className="font-mono text-xs">{e.eventName}</span>
                  <span>{e.count}</span>
                </li>
              ))}
              {!data?.topEvents?.length && (
                <li className="text-muted-foreground">No events tracked yet</li>
              )}
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">By source module</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {(data?.bySource ?? []).map((s) => (
                <li key={s.sourceModule} className="flex justify-between border-b py-1">
                  <span>{s.sourceModule}</span>
                  <span>{s.count}</span>
                </li>
              ))}
              {!data?.bySource?.length && (
                <li className="text-muted-foreground">No sources yet</li>
              )}
            </ul>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
