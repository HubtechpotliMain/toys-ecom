'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { opsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export default function OpsIncidentsPage() {
  const qc = useQueryClient();
  const { data, isError, refetch, isLoading } = useQuery({
    queryKey: queryKeys.ops.incidents(),
    queryFn: async () => {
      const res = await opsApi.incidents();
      return (res.data as Array<{
        id: string;
        title: string;
        severity: string;
        status: string;
        service: string | null;
        createdAt: string;
      }>) ?? [];
    },
  });

  const create = useMutation({
    mutationFn: () =>
      opsApi.createIncident({
        title: 'Manual incident',
        severity: 'medium',
        environment: 'production',
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.ops.incidents() }),
  });

  const ack = useMutation({
    mutationFn: (id: string) => opsApi.acknowledgeIncident(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.ops.incidents() }),
  });

  const resolve = useMutation({
    mutationFn: (id: string) =>
      opsApi.resolveIncident(id, { rootCause: 'Resolved from admin', postMortem: '' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.ops.incidents() }),
  });

  if (isError) {
    return (
      <>
        <PageHeader title="Incidents" description="Status · timeline · post-mortem" />
        <ErrorState onRetry={() => refetch()} />
      </>
    );
  }

  return (
    <>
      <PageHeader title="Incidents" description="Incident management & RCA" />
      <div className="mb-4">
        <Button type="button" onClick={() => create.mutate()} disabled={create.isPending}>
          Open incident
        </Button>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Recent</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {(data ?? []).map((i) => (
            <div key={i.id} className="border-b py-3">
              <div className="font-medium">
                {i.title} · {i.severity} · {i.status}
              </div>
              <div className="mb-2 text-muted-foreground">
                {i.service ?? '—'} · {new Date(i.createdAt).toLocaleString()}
              </div>
              <div className="flex gap-2">
                {i.status === 'open' ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => ack.mutate(i.id)}
                  >
                    Acknowledge
                  </Button>
                ) : null}
                {i.status !== 'resolved' && i.status !== 'post_mortem' ? (
                  <Button type="button" size="sm" onClick={() => resolve.mutate(i.id)}>
                    Resolve
                  </Button>
                ) : null}
              </div>
            </div>
          ))}
          {!isLoading && !(data ?? []).length ? (
            <p className="text-muted-foreground">No incidents</p>
          ) : null}
        </CardContent>
      </Card>
    </>
  );
}
