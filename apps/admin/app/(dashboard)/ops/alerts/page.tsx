'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { opsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export default function OpsAlertsPage() {
  const qc = useQueryClient();
  const { data, isError, refetch, isLoading } = useQuery({
    queryKey: queryKeys.ops.alerts('firing'),
    queryFn: async () => {
      const [alerts, catalog] = await Promise.all([
        opsApi.alerts('firing'),
        opsApi.alertCatalog(),
      ]);
      return {
        alerts: (alerts.data as Array<{
          id: string;
          alertKey: string;
          title: string;
          severity: string;
          message: string | null;
          createdAt: string;
        }>) ?? [],
        catalog: (catalog.data as Array<{ key: string; description: string }>) ?? [],
      };
    },
  });

  const resolve = useMutation({
    mutationFn: (id: string) => opsApi.resolveAlert(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.ops.alerts('firing') }),
  });

  if (isError) {
    return (
      <>
        <PageHeader title="Ops Alerts" description="Critical signal fan-out" />
        <ErrorState onRetry={() => refetch()} />
      </>
    );
  }

  return (
    <>
      <PageHeader title="Ops Alerts" description="Application down · DB · latency · backups…" />
      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="text-base">Firing</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {(data?.alerts ?? []).map((a) => (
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
          {!isLoading && !(data?.alerts ?? []).length ? (
            <p className="text-muted-foreground">No firing alerts</p>
          ) : null}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Catalog</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2 sm:grid-cols-2 text-sm text-muted-foreground">
          {(data?.catalog ?? []).map((c) => (
            <div key={c.key}>
              <span className="font-medium text-foreground">{c.key}</span> — {c.description}
            </div>
          ))}
        </CardContent>
      </Card>
    </>
  );
}
