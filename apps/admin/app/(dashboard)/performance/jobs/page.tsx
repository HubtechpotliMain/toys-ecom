'use client';

import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { performanceApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export default function PerformanceJobsPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.performance.jobs,
    queryFn: async () => {
      const res = await performanceApi.jobs();
      return res.data as Array<{
        domain: string;
        queue: string;
        description: string;
        jobs: string[];
        waiting: number;
        active: number;
        failed: number;
        paused: boolean;
        healthy: boolean;
        queueEnabled: boolean;
      }>;
    },
    refetchInterval: 15000,
  });

  if (isError) return <ErrorState onRetry={() => refetch()} />;

  return (
    <>
      <PageHeader
        title="Background Jobs"
        description="Enterprise async domains — AI, Email, Search, SEO, Analytics never block customer requests"
      />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {(data ?? []).map((d) => (
          <Card key={d.domain}>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center justify-between text-base capitalize">
                <span>{d.domain}</span>
                <span className={d.healthy ? 'text-sm text-green-600' : 'text-sm text-amber-600'}>
                  {d.paused ? 'Paused' : d.healthy ? 'Healthy' : 'Attention'}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p className="text-muted-foreground">{d.description}</p>
              <p className="font-mono text-xs">queue: {d.queue}</p>
              <div className="flex gap-3">
                <span>Waiting: {isLoading ? '—' : d.waiting}</span>
                <span>Active: {d.active}</span>
                <span>Failed: {d.failed}</span>
              </div>
              <p className="text-xs text-muted-foreground">Jobs: {d.jobs.slice(0, 4).join(', ')}{d.jobs.length > 4 ? '…' : ''}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </>
  );
}
