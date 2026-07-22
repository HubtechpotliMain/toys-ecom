'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Activity, BarChart3, Boxes, ListOrdered, Shield, TrendingUp } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { performanceApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

const links = [
  { href: '/performance/cache', title: 'Cache Platform', desc: 'Redis namespaces & invalidation', icon: Boxes },
  { href: '/performance/queues', title: 'Queue Monitor & DLQ', desc: 'Pause, retry, dead letters', icon: ListOrdered },
  { href: '/performance/jobs', title: 'Background Jobs', desc: 'AI, Email, Search, SEO, Analytics', icon: ListOrdered },
  { href: '/performance/observability', title: 'Observability', desc: 'Logs, traces, errors', icon: Activity },
  { href: '/performance/metrics', title: 'API Metrics', desc: 'Latency & Core Web Vitals', icon: BarChart3 },
  { href: '/performance/health', title: 'System Health', desc: 'DB, Redis, queues', icon: Shield },
  { href: '/performance/benchmark', title: 'Benchmarks & Load', desc: 'Stress & regression tests', icon: TrendingUp },
  { href: '/performance/capacity', title: 'Capacity Planning', desc: '10K concurrent scaling', icon: BarChart3 },
];

export default function PerformanceHubPage() {
  const { data, isError, error, refetch, isLoading } = useQuery({
    queryKey: queryKeys.performance.overview,
    queryFn: async () => {
      const res = await performanceApi.overview();
      return res.data as {
        health: { status: string; api: { p95: number }; cache: { totalKeys: number; avgHitRate: number | null } };
        queues: { totals: { waiting: number; active: number; failed: number }; enabled: boolean };
        metrics: Array<{ metricType: string; p95: number; count: number }>;
      };
    },
  });

  if (isError) {
    return (
      <>
        <PageHeader title="Performance Hub" description="Enterprise Performance Engineering Platform" />
        <ErrorState error={error} onRetry={() => refetch()} />
      </>
    );
  }

  const apiP95 = data?.health?.api?.p95 ?? data?.metrics?.find((m) => m.metricType === 'api_latency')?.p95 ?? 0;

  return (
    <>
      <PageHeader
        title="Performance Hub"
        description="Caching, queues, metrics, and scalability — independent infrastructure layer"
      />

      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">System Status</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold capitalize">
            {isLoading ? '—' : data?.health?.status ?? 'unknown'}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">API p95</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">
            {isLoading ? '—' : `${apiP95}ms`}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Queue Backlog</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">
            {isLoading ? '—' : data?.queues?.totals?.waiting ?? 0}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Cache Keys</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">
            {isLoading ? '—' : data?.health?.cache?.totalKeys ?? 0}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {links.map((link) => (
          <Link key={link.href} href={link.href}>
            <Card className="h-full transition-colors hover:bg-muted/50">
              <CardHeader className="flex flex-row items-center gap-3 space-y-0">
                <link.icon className="h-5 w-5 text-primary" />
                <CardTitle className="text-base">{link.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">{link.desc}</p>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}
