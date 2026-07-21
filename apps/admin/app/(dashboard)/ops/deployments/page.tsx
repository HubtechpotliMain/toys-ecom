'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { opsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export default function OpsDeploymentsPage() {
  const qc = useQueryClient();
  const { data, isError, refetch, isLoading } = useQuery({
    queryKey: queryKeys.ops.deployments(),
    queryFn: async () => {
      const res = await opsApi.deployments();
      return (res.data as Array<{
        id: string;
        environment: string;
        service: string;
        status: string;
        strategy: string;
        commitSha: string | null;
        createdAt: string;
      }>) ?? [];
    },
  });

  const rollback = useMutation({
    mutationFn: () =>
      opsApi.rollback({ environment: 'production', service: 'api', reason: 'admin_ui' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.ops.deployments() }),
  });

  if (isError) {
    return (
      <>
        <PageHeader title="Deployments" description="Release history & rollback" />
        <ErrorState onRetry={() => refetch()} />
      </>
    );
  }

  return (
    <>
      <PageHeader title="Deployments" description="Rolling · blue-green · canary ready" />
      <div className="mb-4">
        <Button
          type="button"
          variant="outline"
          onClick={() => rollback.mutate()}
          disabled={rollback.isPending}
        >
          Record API production rollback
        </Button>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Recent {isLoading ? '…' : ''}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {(data ?? []).map((d) => (
            <div key={d.id} className="border-b py-3">
              <div className="font-medium">
                {d.service} · {d.environment} · {d.status} · {d.strategy}
              </div>
              <div className="text-muted-foreground">
                {d.commitSha?.slice(0, 8) ?? '—'} · {new Date(d.createdAt).toLocaleString()}
              </div>
            </div>
          ))}
          {!isLoading && !(data ?? []).length ? (
            <p className="text-muted-foreground">CI posts via POST /ops/ci/deploy</p>
          ) : null}
        </CardContent>
      </Card>
    </>
  );
}
