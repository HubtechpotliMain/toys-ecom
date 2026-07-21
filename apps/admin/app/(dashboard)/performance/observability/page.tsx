'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Button } from '@repo/ui/button';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { performanceApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export default function PerformanceObservabilityPage() {
  const qc = useQueryClient();
  const { data, isError, refetch, isLoading } = useQuery({
    queryKey: queryKeys.performance.observability,
    queryFn: async () => {
      const res = await performanceApi.observability();
      return res.data as {
        traceSummary: { count: number; errorRate: number; avgMs: number; p95Ms: number };
        errors: {
          totalTracked: number;
          bufferSize: number;
          last5xxInBuffer: number;
          byStatus: Record<string, number>;
          recent: Array<{ id: string; status: number; code: string; message: string; path?: string; timestamp: string }>;
        };
        logs: Array<{ level: string; message: string; requestId?: string; timestamp: string; module?: string }>;
        traces: Array<{ spanId: string; name: string; durationMs: number; status: string; timestamp: string }>;
      };
    },
    refetchInterval: 10000,
  });

  const clear = useMutation({
    mutationFn: () => performanceApi.clearErrors(),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.performance.observability }),
  });

  if (isError) return <ErrorState onRetry={() => refetch()} />;

  return (
    <>
      <PageHeader
        title="Observability"
        description="Structured logs, request traces, and error tracking"
        actions={
          <Button variant="outline" disabled={clear.isPending} onClick={() => clear.mutate()}>
            Clear errors
          </Button>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Trace samples', value: data?.traceSummary?.count ?? 0 },
          { label: 'Trace p95', value: `${data?.traceSummary?.p95Ms ?? 0}ms` },
          { label: 'Error rate', value: `${data?.traceSummary?.errorRate ?? 0}%` },
          { label: '5xx in buffer', value: data?.errors?.last5xxInBuffer ?? 0 },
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
          <CardHeader><CardTitle>Recent Errors</CardTitle></CardHeader>
          <CardContent>
            <ul className="max-h-80 space-y-2 overflow-y-auto text-sm">
              {(data?.errors?.recent ?? []).map((e) => (
                <li key={e.id} className="border-b pb-2">
                  <span className="font-medium text-destructive">{e.status} {e.code}</span>
                  <p className="truncate">{e.message}</p>
                  <p className="text-xs text-muted-foreground">{e.path} · {new Date(e.timestamp).toLocaleString()}</p>
                </li>
              ))}
              {!data?.errors?.recent?.length && <li className="text-muted-foreground">No errors tracked.</li>}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Recent Traces</CardTitle></CardHeader>
          <CardContent>
            <ul className="max-h-80 space-y-2 overflow-y-auto text-sm">
              {(data?.traces ?? []).slice(0, 20).map((t) => (
                <li key={t.spanId} className="flex justify-between border-b pb-2">
                  <span className="truncate font-mono text-xs">{t.name}</span>
                  <span>{t.durationMs}ms · {t.status}</span>
                </li>
              ))}
              {!data?.traces?.length && <li className="text-muted-foreground">No traces yet — traffic will populate.</li>}
            </ul>
          </CardContent>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader><CardTitle>Structured Logs</CardTitle></CardHeader>
        <CardContent>
          <ul className="max-h-64 space-y-1 overflow-y-auto font-mono text-xs">
            {(data?.logs ?? []).slice(0, 30).map((l, i) => (
              <li key={i}>
                [{l.timestamp}] {l.level.toUpperCase()} {l.requestId ? `(${l.requestId.slice(0, 8)})` : ''} {l.message}
              </li>
            ))}
            {!data?.logs?.length && <li className="text-muted-foreground">No structured logs in buffer.</li>}
          </ul>
        </CardContent>
      </Card>
    </>
  );
}
