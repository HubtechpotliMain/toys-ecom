'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Button } from '@repo/ui/button';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { performanceApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export default function PerformanceCachePage() {
  const qc = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.performance.cache,
    queryFn: async () => {
      const res = await performanceApi.cache();
      return res.data as {
        namespaces: Array<{
          namespace: string;
          label: string;
          keyCount: number;
          hitRate: number | null;
          ttlSeconds: number;
        }>;
        recentInvalidations: Array<{ namespace: string; keysDeleted: number; createdAt: string }>;
      };
    },
  });

  const invalidate = useMutation({
    mutationFn: (namespace: string) => performanceApi.invalidateCache(namespace),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.performance.cache }),
  });

  const invalidateAll = useMutation({
    mutationFn: () => performanceApi.invalidateAllCache(),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.performance.cache }),
  });

  if (isError) return <ErrorState onRetry={() => refetch()} />;

  return (
    <>
      <PageHeader
        title="Cache Platform"
        description="Unified Redis cache namespaces with automatic invalidation tracking"
        actions={
          <Button
            variant="outline"
            disabled={invalidateAll.isPending}
            onClick={() => invalidateAll.mutate()}
          >
            Invalidate All
          </Button>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {(data?.namespaces ?? []).map((ns) => (
          <Card key={ns.namespace}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm">{ns.label}</CardTitle>
              <Button
                size="sm"
                variant="ghost"
                disabled={invalidate.isPending}
                onClick={() => invalidate.mutate(ns.namespace)}
              >
                Flush
              </Button>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              <p>Keys: {isLoading ? '—' : ns.keyCount}</p>
              <p>Hit rate: {ns.hitRate != null ? `${ns.hitRate}%` : '—'}</p>
              <p className="text-muted-foreground">TTL: {ns.ttlSeconds}s</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent Invalidations</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="space-y-2 text-sm">
            {(data?.recentInvalidations ?? []).slice(0, 10).map((inv, i) => (
              <li key={i} className="flex justify-between border-b pb-2">
                <span>{inv.namespace}</span>
                <span className="text-muted-foreground">
                  {inv.keysDeleted} keys · {new Date(inv.createdAt).toLocaleString()}
                </span>
              </li>
            ))}
            {!isLoading && !data?.recentInvalidations?.length && (
              <li className="text-muted-foreground">No invalidations recorded yet.</li>
            )}
          </ul>
        </CardContent>
      </Card>
    </>
  );
}
