'use client';

import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { performanceApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

function StatusBadge({ status }: { status: string }) {
  const color =
    status === 'ok' || status === 'healthy'
      ? 'text-green-600'
      : status === 'degraded'
        ? 'text-amber-600'
        : 'text-red-600';
  return <span className={`font-semibold capitalize ${color}`}>{status}</span>;
}

export default function PerformanceHealthPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.performance.health,
    queryFn: async () => {
      const res = await performanceApi.health();
      return res.data as {
        status: string;
        services: Record<string, string>;
        database: { status: string; latencyMs?: number };
        redis: { status: string; latencyMs?: number; usingMemoryFallback?: boolean };
        queues: { enabled: boolean; waiting: number; active: number; failed: number };
        api: { p95: number; count: number };
        cache: { totalKeys: number; avgHitRate: number | null; namespaces: number };
      };
    },
    refetchInterval: 30000,
  });

  if (isError) return <ErrorState onRetry={() => refetch()} />;

  return (
    <>
      <PageHeader title="System Health" description="Extended health checks — DB, Redis, queues, cache" />

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Overall</CardTitle>
        </CardHeader>
        <CardContent className="text-2xl">
          {isLoading ? '—' : <StatusBadge status={data?.status ?? 'unknown'} />}
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Object.entries(data?.services ?? {}).map(([name, status]) => (
          <Card key={name}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm capitalize">{name}</CardTitle>
            </CardHeader>
            <CardContent>
              <StatusBadge status={status} />
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Database</CardTitle></CardHeader>
          <CardContent className="text-sm space-y-1">
            <p>Status: <StatusBadge status={data?.database?.status ?? 'unknown'} /></p>
            <p>Latency: {data?.database?.latencyMs ?? '—'}ms</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Redis</CardTitle></CardHeader>
          <CardContent className="text-sm space-y-1">
            <p>Status: <StatusBadge status={data?.redis?.status ?? 'unknown'} /></p>
            <p>Latency: {data?.redis?.latencyMs ?? '—'}ms</p>
            {data?.redis?.usingMemoryFallback && (
              <p className="text-amber-600">Using in-memory fallback</p>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
