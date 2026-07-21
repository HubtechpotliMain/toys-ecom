'use client';

import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { performanceApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export default function PerformanceMetricsPage() {
  const { data: metrics, isError, refetch, isLoading } = useQuery({
    queryKey: queryKeys.performance.metrics(7),
    queryFn: async () => {
      const res = await performanceApi.metrics(7);
      return res.data as {
        live: Array<{ metricType: string; count: number; avg: number; p50: number; p95: number; p99: number }>;
        budgets: Array<{ slug: string; name: string; targetValue: string; metricType: string }>;
        slowQueries: Array<{ queryPreview: string; durationMs: number; route: string | null }>;
      };
    },
  });

  const { data: routes } = useQuery({
    queryKey: queryKeys.performance.routes,
    queryFn: async () => {
      const res = await performanceApi.topRoutes();
      return res.data as Array<{ route: string; count: number; avg: number; p95: number }>;
    },
  });

  if (isError) return <ErrorState onRetry={() => refetch()} />;

  return (
    <>
      <PageHeader title="API & Web Vitals" description="Live latency, Core Web Vitals from storefront, and performance budgets" />

      <div className="mb-6">
        <h2 className="mb-3 text-sm font-medium text-muted-foreground">Core Web Vitals (storefront)</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {['lcp', 'fcp', 'cls', 'inp', 'ttfb'].map((vital) => {
            const m = metrics?.live?.find((x) => x.metricType === vital);
            const budget = metrics?.budgets?.find((b) => b.metricType === vital || b.slug.includes(vital));
            return (
              <Card key={vital}>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm uppercase">{vital}</CardTitle>
                </CardHeader>
                <CardContent className="text-sm">
                  <p className="text-2xl font-bold">
                    {m?.p95 != null ? `${m.p95}${vital === 'cls' ? '' : 'ms'}` : '—'}
                  </p>
                  {budget && (
                    <p className="text-muted-foreground">Budget: &lt;{budget.targetValue}{vital === 'cls' ? '' : 'ms'}</p>
                  )}
                  <p className="text-xs text-muted-foreground">{m?.count ?? 0} samples</p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {(metrics?.live ?? [])
          .filter((m) => m.count > 0 && !['lcp', 'fcp', 'cls', 'inp', 'ttfb'].includes(m.metricType))
          .map((m) => (
            <Card key={m.metricType}>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm capitalize">{m.metricType.replace(/_/g, ' ')}</CardTitle>
              </CardHeader>
              <CardContent className="text-sm space-y-1">
                <p>p95: <strong>{m.p95}ms</strong></p>
                <p>p50: {m.p50}ms · avg: {m.avg}ms</p>
                <p className="text-muted-foreground">{m.count} samples</p>
              </CardContent>
            </Card>
          ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Performance Budgets</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {(metrics?.budgets ?? []).map((b) => (
                <li key={b.slug} className="flex justify-between border-b pb-2">
                  <span>{b.name}</span>
                  <span className="font-medium">&lt;{b.targetValue}ms</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Top Routes (p95)</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {(routes ?? []).slice(0, 12).map((r) => (
                <li key={r.route} className="flex justify-between gap-4 border-b pb-2">
                  <span className="truncate font-mono text-xs">{r.route}</span>
                  <span>{r.p95}ms</span>
                </li>
              ))}
              {!routes?.length && !isLoading && (
                <li className="text-muted-foreground">No route samples yet.</li>
              )}
            </ul>
          </CardContent>
        </Card>
      </div>

      {(metrics?.slowQueries?.length ?? 0) > 0 && (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Slow Queries</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3 text-sm">
              {metrics!.slowQueries.slice(0, 8).map((q, i) => (
                <li key={i} className="rounded border p-3">
                  <p className="font-medium text-destructive">{q.durationMs}ms</p>
                  <p className="font-mono text-xs text-muted-foreground truncate">{q.queryPreview}</p>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </>
  );
}
