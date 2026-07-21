'use client';

import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { performanceApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export default function PerformanceCapacityPage() {
  const { data, isError, refetch, isLoading } = useQuery({
    queryKey: queryKeys.performance.capacity,
    queryFn: async () => {
      const res = await performanceApi.capacity();
      return res.data as {
        targetConcurrentUsers: number;
        estimatedSustainableConcurrent: number;
        headroom: { apiPercent: number; searchPercent: number };
        live: {
          apiP95: number;
          searchP95: number;
          queueWaiting: number;
          queueFailed: number;
          cacheHitRate: number | null;
          healthStatus: string;
        };
        horizontalScaling: {
          recommendedApiReplicas: number;
          recommendedSearchReplicas: number;
          redisRequired: boolean;
          queueWorkersIndependent: boolean;
        };
        recommendations: string[];
      };
    },
    refetchInterval: 30000,
  });

  if (isError) return <ErrorState onRetry={() => refetch()} />;

  return (
    <>
      <PageHeader
        title="Capacity Planning"
        description="Horizontal scaling guidance for 10,000 concurrent users"
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Target concurrent', value: data?.targetConcurrentUsers?.toLocaleString() },
          { label: 'Estimated capacity', value: data?.estimatedSustainableConcurrent?.toLocaleString() },
          { label: 'API headroom', value: `${data?.headroom?.apiPercent ?? 0}%` },
          { label: 'Search headroom', value: `${data?.headroom?.searchPercent ?? 0}%` },
        ].map((s) => (
          <Card key={s.label}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground">{s.label}</CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-bold">{isLoading ? '—' : s.value}</CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Live Signals</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>API p95: {data?.live?.apiP95 ?? 0}ms</p>
            <p>Search p95: {data?.live?.searchP95 ?? 0}ms</p>
            <p>Queue waiting: {data?.live?.queueWaiting ?? 0}</p>
            <p>Queue failed: {data?.live?.queueFailed ?? 0}</p>
            <p>Cache hit rate: {data?.live?.cacheHitRate != null ? `${data.live.cacheHitRate}%` : '—'}</p>
            <p>Health: {data?.live?.healthStatus ?? '—'}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Horizontal Scaling</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>Recommended API replicas: <strong>{data?.horizontalScaling?.recommendedApiReplicas ?? 1}</strong></p>
            <p>Recommended search replicas: <strong>{data?.horizontalScaling?.recommendedSearchReplicas ?? 1}</strong></p>
            <p>Redis required: {data?.horizontalScaling?.redisRequired ? 'Yes' : 'No'}</p>
            <p>Independent queue workers: {data?.horizontalScaling?.queueWorkersIndependent ? 'Yes' : 'No'}</p>
          </CardContent>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader><CardTitle>Recommendations</CardTitle></CardHeader>
        <CardContent>
          <ul className="list-disc space-y-2 pl-5 text-sm">
            {(data?.recommendations ?? []).map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </>
  );
}
