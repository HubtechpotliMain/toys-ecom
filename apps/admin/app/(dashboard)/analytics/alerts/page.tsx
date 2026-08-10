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

export default function AnalyticsAlertsPage() {
  const qc = useQueryClient();

  const rules = useQuery({
    queryKey: queryKeys.analyticsPlatform.alertRules,
    queryFn: async () => {
      const res = await analyticsPlatformApi.alertRules();
      return (res.data as Array<{
        id: string;
        slug: string;
        name: string;
        alertType: string;
        metricKey: string;
        operator: string;
        threshold: string;
        severity: string;
        isActive: boolean;
      }>) ?? [];
    },
    retry: false,
    refetchOnWindowFocus: false,
  });

  const events = useQuery({
    queryKey: queryKeys.analyticsPlatform.alerts(),
    queryFn: async () => {
      const res = await analyticsPlatformApi.alerts();
      return (res.data as Array<{
        id: string;
        title: string;
        message: string;
        severity: string;
        status: string;
        createdAt: string;
      }>) ?? [];
    },
    retry: false,
    refetchOnWindowFocus: false,
  });

  const evaluate = useMutation({
    mutationFn: () => analyticsPlatformApi.evaluateAlerts(),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.analyticsPlatform.alerts() });
    },
  });

  const ack = useMutation({
    mutationFn: (id: string) => analyticsPlatformApi.acknowledgeAlert(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.analyticsPlatform.alerts() }),
  });

  const resolve = useMutation({
    mutationFn: (id: string) => analyticsPlatformApi.resolveAlert(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.analyticsPlatform.alerts() }),
  });

  return (
    <>
      <PageHeader
        title="Alerts"
        description="Config-driven KPI monitors — thresholds live in alert rules"
        actions={
          <Button size="sm" onClick={() => evaluate.mutate()} disabled={evaluate.isPending}>
            {evaluate.isPending ? 'Evaluating…' : 'Evaluate now'}
          </Button>
        }
      />

      <div className="mb-8 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Alert rules</CardTitle>
          </CardHeader>
          <CardContent>
            {rules.isError ? (
              <ErrorState
                message="Could not load alert rules"
                onRetry={() => void rules.refetch()}
              />
            ) : rules.isLoading ? (
              <div className="space-y-2">
                {[1, 2, 3].map((i) => <div key={i} className="h-10 animate-pulse rounded bg-muted" />)}
              </div>
            ) : (
              <ul className="space-y-2 text-sm">
                {(rules.data ?? []).map((r) => (
                  <li key={r.id} className="flex justify-between gap-2 border-b py-2">
                    <div>
                      <div className="font-medium">{r.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {r.metricKey} {r.operator} {r.threshold} · {r.severity}
                        {!r.isActive ? ' · inactive' : ''}
                      </div>
                    </div>
                    <StatusBadge status={r.alertType} />
                  </li>
                ))}
                {(rules.data ?? []).length === 0 && (
                  <li className="py-4 text-center text-muted-foreground">No alert rules configured yet.</li>
                )}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent alerts</CardTitle>
          </CardHeader>
          <CardContent>
            {events.isError ? (
              <ErrorState
                message="Could not load recent alerts"
                onRetry={() => void events.refetch()}
              />
            ) : events.isLoading ? (
              <div className="space-y-2">
                {[1, 2, 3].map((i) => <div key={i} className="h-14 animate-pulse rounded bg-muted" />)}
              </div>
            ) : (
              <ul className="space-y-3 text-sm">
                {(events.data ?? []).map((e) => (
                  <li key={e.id} className="border-b py-2">
                    <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium">{e.title}</span>
                      <StatusBadge status={e.status} />
                    </div>
                    <p className="text-muted-foreground">{e.message}</p>
                    <div className="mt-2 flex items-center gap-2">
                      <span className="text-xs text-muted-foreground">{formatDateTime(e.createdAt)}</span>
                      {e.status === 'open' && (
                        <>
                          <Button size="sm" variant="outline" onClick={() => ack.mutate(e.id)}>
                            Ack
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => resolve.mutate(e.id)}>
                            Resolve
                          </Button>
                        </>
                      )}
                    </div>
                  </li>
                ))}
                {!events.data?.length && (
                  <li className="py-4 text-center text-muted-foreground">No alerts fired yet</li>
                )}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
