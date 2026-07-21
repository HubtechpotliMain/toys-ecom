'use client';

import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { opsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export default function OpsHealthPage() {
  const { data, isError, refetch, isLoading } = useQuery({
    queryKey: queryKeys.ops.dashboard,
    queryFn: async () => {
      const res = await opsApi.dashboard();
      return res.data as {
        health: { status: string; checks: Record<string, string>; at: string } | null;
        environments: number;
      };
    },
    refetchInterval: 30_000,
  });

  if (isError) {
    return (
      <>
        <PageHeader title="Ops Health" description="Continuous infrastructure probes" />
        <ErrorState onRetry={() => refetch()} />
      </>
    );
  }

  const checks = data?.health?.checks ?? {};

  return (
    <>
      <PageHeader title="Ops Health" description="Public scrape: GET /v1/ops/health" />
      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="text-base">
            Overall: {isLoading ? '…' : data?.health?.status ?? 'unknown'}
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 text-sm">
          {Object.entries(checks).map(([k, v]) => (
            <div key={k} className="flex justify-between border-b py-2">
              <span className="capitalize">{k}</span>
              <span className="font-medium">{String(v)}</span>
            </div>
          ))}
          {!isLoading && !Object.keys(checks).length ? (
            <p className="text-muted-foreground">No snapshot yet — hit /ops/health once</p>
          ) : null}
        </CardContent>
      </Card>
    </>
  );
}
