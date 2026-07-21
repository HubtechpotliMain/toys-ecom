'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { securityApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export default function SecurityThreatsPage() {
  const qc = useQueryClient();
  const { data, isError, refetch, isLoading } = useQuery({
    queryKey: queryKeys.security.threats('open'),
    queryFn: async () => {
      const res = await securityApi.threats('open');
      return (res.data as Array<{
        id: string;
        alertType: string;
        severity: string;
        title: string;
        description?: string;
        createdAt: string;
      }>) ?? [];
    },
  });

  const ack = useMutation({
    mutationFn: (id: string) => securityApi.acknowledgeThreat(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['security', 'threats'] }),
  });

  const scan = useMutation({
    mutationFn: () => securityApi.scanThreats(),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['security', 'threats'] }),
  });

  if (isError) {
    return (
      <>
        <PageHeader title="Threat Detection" description="Security alerts & monitoring" />
        <ErrorState onRetry={() => refetch()} />
      </>
    );
  }

  return (
    <>
      <PageHeader title="Threat Detection" description="Failed-login spikes and high-risk alerts" />
      <div className="mb-4">
        <Button type="button" onClick={() => scan.mutate()} disabled={scan.isPending}>
          Scan failed logins
        </Button>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Open threats {isLoading ? '…' : `(${data?.length ?? 0})`}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {(data ?? []).map((t) => (
            <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 border-b py-3 text-sm">
              <div>
                <div className="font-medium">{t.title}</div>
                <div className="text-muted-foreground">
                  {t.alertType} · {t.severity} · {new Date(t.createdAt).toLocaleString()}
                </div>
                {t.description ? <p className="mt-1 text-xs">{t.description}</p> : null}
              </div>
              <Button size="sm" variant="outline" onClick={() => ack.mutate(t.id)}>Acknowledge</Button>
            </div>
          ))}
          {!isLoading && !(data ?? []).length ? (
            <p className="text-sm text-muted-foreground">No open threats</p>
          ) : null}
        </CardContent>
      </Card>
    </>
  );
}
