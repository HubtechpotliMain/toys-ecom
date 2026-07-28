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

export default function OpsBackupsPage() {
  const qc = useQueryClient();

  const jobsQuery = useApi({
    queryKey: queryKeys.ops.backups(),
    queryFn: async () => {
      const res = await opsApi.backups();
      if (!res.success) throw new Error(res.error?.message ?? 'Failed to load backups');
      return (res.data as Array<{
        id: string;
        backupType: string;
        environment: string;
        status: string;
        verified: boolean;
        createdAt: string;
      }>) ?? [];
    },
  });

  const policyQuery = useApi({
    queryKey: [...queryKeys.ops.backups(), 'policy'] as const,
    queryFn: async () => {
      const res = await opsApi.backupPolicy();
      if (!res.success) throw new Error(res.error?.message ?? 'Failed to load policy');
      return res.data as Record<string, unknown>;
    },
  });

  const verify = useMutation({
    mutationFn: (id: string) => opsApi.verifyBackup(id, { ok: true }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.ops.backups() }),
  });

  return (
    <>
      <PageHeader title="Backups" description="Daily / weekly / monthly · verified restores" />

      <WidgetErrorBoundary name="Backup Policy" onReset={() => void policyQuery.refetch()}>
        <WidgetShell
          loading={policyQuery.isLoading}
          error={policyQuery.isError ? policyQuery.error : undefined}
          onRetry={() => void policyQuery.refetch()}
          skeleton={
            <Card className="mb-6">
              <CardHeader><CardTitle className="text-base">Policy</CardTitle></CardHeader>
              <CardContent><TableSkeleton rows={2} /></CardContent>
            </Card>
          }
        >
          <Card className="mb-6">
            <CardHeader>
              <CardTitle className="text-base">Policy</CardTitle>
            </CardHeader>
            <CardContent>
              <pre className="overflow-x-auto text-xs text-muted-foreground">
                {JSON.stringify(policyQuery.data ?? {}, null, 2)}
              </pre>
            </CardContent>
          </Card>
        </WidgetShell>
      </WidgetErrorBoundary>

      <WidgetErrorBoundary name="Backup Jobs" onReset={() => void jobsQuery.refetch()}>
        <WidgetShell
          loading={jobsQuery.isLoading}
          error={jobsQuery.isError ? jobsQuery.error : undefined}
          onRetry={() => void jobsQuery.refetch()}
          skeleton={
            <Card>
              <CardHeader><CardTitle className="text-base">Jobs</CardTitle></CardHeader>
              <CardContent><TableSkeleton rows={4} /></CardContent>
            </Card>
          }
        >
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Jobs</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {(jobsQuery.data ?? []).map((b) => (
                <div key={b.id} className="flex items-center justify-between border-b py-3">
                  <div>
                    <div className="font-medium">
                      {b.backupType} · {b.environment} · {b.status}
                    </div>
                    <div className="text-muted-foreground">
                      {b.verified ? 'verified' : 'unverified'} ·{' '}
                      {new Date(b.createdAt).toLocaleString()}
                    </div>
                  </div>
                  {!b.verified ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => verify.mutate(b.id)}
                      disabled={verify.isPending}
                    >
                      Mark verified
                    </Button>
                  ) : null}
                </div>
              ))}
              {!jobsQuery.isLoading && !(jobsQuery.data ?? []).length ? (
                <p className="text-muted-foreground">ops-backup.yml posts results here</p>
              ) : null}
            </CardContent>
          </Card>
        </WidgetShell>
      </WidgetErrorBoundary>
    </>
  );
}
