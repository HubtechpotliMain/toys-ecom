'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { qualityApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export default function QualityGatesPage() {
  const qc = useQueryClient();
  const { data, isError, refetch, isLoading } = useQuery({
    queryKey: queryKeys.quality.gates,
    queryFn: async () => {
      const res = await qualityApi.gates();
      return (res.data as Array<{
        id: string;
        gateName: string;
        status: string;
        score: string | null;
        checks: Record<string, unknown>;
        createdAt: string;
      }>) ?? [];
    },
  });

  const evaluate = useMutation({
    mutationFn: () =>
      qualityApi.evaluateGate({
        checks: {
          unit: true,
          integration: true,
          e2e: true,
          coverage: true,
          security: true,
          accessibility: true,
          performance: true,
          contracts: true,
        },
        blocking: true,
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.quality.gates }),
  });

  if (isError) {
    return (
      <>
        <PageHeader title="Quality Gates" description="Deployment readiness" />
        <ErrorState onRetry={() => refetch()} />
      </>
    );
  }

  return (
    <>
      <PageHeader title="Quality Gates" description="Pass → merge & deploy · Fail → block" />
      <div className="mb-4">
        <Button type="button" onClick={() => evaluate.mutate()} disabled={evaluate.isPending}>
          Run deployment gate (all green)
        </Button>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">History {isLoading ? '…' : ''}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {(data ?? []).map((g) => (
            <div key={g.id} className="border-b py-3">
              <div className="font-medium">
                {g.gateName} · {g.status} · score {g.score ?? '—'}
              </div>
              <pre className="mt-1 overflow-x-auto text-xs text-muted-foreground">
                {JSON.stringify(g.checks, null, 2)}
              </pre>
              <div className="text-muted-foreground">{new Date(g.createdAt).toLocaleString()}</div>
            </div>
          ))}
          {!isLoading && !(data ?? []).length ? (
            <p className="text-muted-foreground">No gates yet — CI quality-gate.mjs posts results</p>
          ) : null}
        </CardContent>
      </Card>
    </>
  );
}
