'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Button } from '@repo/ui/button';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { analyticsPlatformApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { formatDateTime } from '@/lib/utils';

export default function AnalyticsPerformancePage() {
  const qc = useQueryClient();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.analyticsPlatform.performance,
    queryFn: async () => {
      const res = await analyticsPlatformApi.performance();
      return res.data as {
        lastRun: {
          id: string;
          status: string;
          rowsTouched: number;
          durationMs?: number | null;
          createdAt: string;
          runType: string;
        } | null;
        recent: Array<{
          id: string;
          status: string;
          rowsTouched: number;
          durationMs?: number | null;
          createdAt: string;
          runType: string;
        }>;
        recommendations: string[];
      };
    },
  });

  const run = useMutation({
    mutationFn: () => analyticsPlatformApi.runAggregate(7),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.analyticsPlatform.performance }),
  });

  if (isError) {
    return (
      <>
        <PageHeader title="Performance" />
        <ErrorState onRetry={() => refetch()} />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Performance"
        description="Incremental aggregation, cache warming, and run history"
        actions={
          <Button size="sm" onClick={() => run.mutate()} disabled={run.isPending}>
            {run.isPending ? 'Running…' : 'Run aggregate (7d)'}
          </Button>
        }
      />

      <div className="mb-8 grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Last run status</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? '—' : <StatusBadge status={data?.lastRun?.status ?? 'none'} />}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Rows touched</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">
            {data?.lastRun?.rowsTouched ?? '—'}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Duration</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">
            {data?.lastRun?.durationMs != null ? `${data.lastRun.durationMs}ms` : '—'}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent aggregation runs</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {(data?.recent ?? []).map((r) => (
                <li key={r.id} className="flex justify-between border-b py-2">
                  <div>
                    <div className="font-medium">{r.runType}</div>
                    <div className="text-xs text-muted-foreground">
                      {formatDateTime(r.createdAt)} · {r.rowsTouched} rows
                      {r.durationMs != null ? ` · ${r.durationMs}ms` : ''}
                    </div>
                  </div>
                  <StatusBadge status={r.status} />
                </li>
              ))}
              {!data?.recent?.length && (
                <li className="text-muted-foreground">No aggregation runs yet</li>
              )}
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Tuning notes</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="list-disc space-y-2 pl-5 text-sm text-muted-foreground">
              {(data?.recommendations ?? []).map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
