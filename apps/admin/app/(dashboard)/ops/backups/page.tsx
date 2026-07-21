'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { opsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export default function OpsBackupsPage() {
  const qc = useQueryClient();
  const { data, isError, refetch, isLoading } = useQuery({
    queryKey: queryKeys.ops.backups(),
    queryFn: async () => {
      const [jobs, policy] = await Promise.all([opsApi.backups(), opsApi.backupPolicy()]);
      return {
        jobs: (jobs.data as Array<{
          id: string;
          backupType: string;
          environment: string;
          status: string;
          verified: boolean;
          createdAt: string;
        }>) ?? [],
        policy: policy.data as Record<string, unknown>,
      };
    },
  });

  const verify = useMutation({
    mutationFn: (id: string) => opsApi.verifyBackup(id, { ok: true }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.ops.backups() }),
  });

  if (isError) {
    return (
      <>
        <PageHeader title="Backups" description="Database · media · config" />
        <ErrorState onRetry={() => refetch()} />
      </>
    );
  }

  return (
    <>
      <PageHeader title="Backups" description="Daily / weekly / monthly · verified restores" />
      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="text-base">Policy</CardTitle>
        </CardHeader>
        <CardContent>
          <pre className="overflow-x-auto text-xs text-muted-foreground">
            {isLoading ? '…' : JSON.stringify(data?.policy ?? {}, null, 2)}
          </pre>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Jobs</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {(data?.jobs ?? []).map((b) => (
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
          {!isLoading && !(data?.jobs ?? []).length ? (
            <p className="text-muted-foreground">ops-backup.yml posts results here</p>
          ) : null}
        </CardContent>
      </Card>
    </>
  );
}
