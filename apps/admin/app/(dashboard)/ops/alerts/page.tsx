'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { WidgetShell } from '@/components/widgets/widget-shell';
import { WidgetErrorBoundary } from '@/components/widgets/widget-error-boundary';
import { TableSkeleton } from '@/components/skeletons';
import { opsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { useApi } from '@/lib/hooks/use-api';

export default function OpsAlertsPage() {
  const qc = useQueryClient();

  const alertsQuery = useApi({
    queryKey: queryKeys.ops.alerts('firing'),
    queryFn: async () => {
      const res = await opsApi.alerts('firing');
      if (!res.success) throw new Error(res.error?.message ?? 'Failed to load alerts');
      return (res.data as Array<{
        id: string;
        alertKey: string;
        title: string;
        severity: string;
        message: string | null;
        createdAt: string;
      }>) ?? [];
    },
  });

  const catalogQuery = useApi({
    queryKey: [...queryKeys.ops.alerts('firing'), 'catalog'] as const,
    queryFn: async () => {
      const res = await opsApi.alertCatalog();
      if (!res.success) throw new Error(res.error?.message ?? 'Failed to load catalog');
      return (res.data as Array<{ key: string; description: string }>) ?? [];
    },
  });

  const resolve = useMutation({
    mutationFn: (id: string) => opsApi.resolveAlert(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.ops.alerts('firing') }),
  });

  return (
    <>
      <PageHeader title="Ops Alerts" description="Application down · DB · latency · backups…" />
      <WidgetErrorBoundary name="Firing Alerts" onReset={() => void alertsQuery.refetch()}>
        <WidgetShell
          title="Firing"
          loading={alertsQuery.isLoading}
          error={alertsQuery.isError ? alertsQuery.error : undefined}
          onRetry={() => void alertsQuery.refetch()}
          skeleton={
            <Card className="mb-6">
              <CardHeader><CardTitle className="text-base">Firing</CardTitle></CardHeader>
              <CardContent><TableSkeleton rows={4} /></CardContent>
            </Card>
          }
        >
          <Card className="mb-6">
            <CardHeader>
              <CardTitle className="text-base">Firing</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {(alertsQuery.data ?? []).map((a) => (
                <div key={a.id} className="flex items-center justify-between border-b py-3">
                  <div>
                    <div className="font-medium">
                      {a.title} · {a.severity}
                    </div>
                    <div className="text-muted-foreground">
                      {a.alertKey} · {a.message ?? ''} · {new Date(a.createdAt).toLocaleString()}
                    </div>
                  </div>
                  <Button type="button" size="sm" variant="outline" onClick={() => resolve.mutate(a.id)}>
                    Resolve
                  </Button>
                </div>
              ))}
              {!alertsQuery.isLoading && !(alertsQuery.data ?? []).length ? (
                <p className="text-muted-foreground">No firing alerts</p>
              ) : null}
            </CardContent>
          </Card>
        </WidgetShell>
      </WidgetErrorBoundary>

      <WidgetErrorBoundary name="Alert Catalog" onReset={() => void catalogQuery.refetch()}>
        <WidgetShell
          loading={catalogQuery.isLoading}
          error={catalogQuery.isError ? catalogQuery.error : undefined}
          onRetry={() => void catalogQuery.refetch()}
          skeleton={
            <Card>
              <CardHeader><CardTitle className="text-base">Catalog</CardTitle></CardHeader>
              <CardContent><TableSkeleton rows={3} /></CardContent>
            </Card>
          }
        >
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Catalog</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2 sm:grid-cols-2 text-sm text-muted-foreground">
              {(catalogQuery.data ?? []).map((c) => (
                <div key={c.key}>
                  <span className="font-medium text-foreground">{c.key}</span> — {c.description}
                </div>
              ))}
            </CardContent>
          </Card>
        </WidgetShell>
      </WidgetErrorBoundary>
    </>
  );
}
