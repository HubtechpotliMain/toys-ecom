'use client';

import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { analyticsPlatformApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { formatDateTime } from '@/lib/utils';

export default function AnalyticsExportsPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.analyticsPlatform.exports,
    queryFn: async () => {
      const res = await analyticsPlatformApi.exports();
      return (res.data as Array<{
        id: string;
        format: string;
        status: string;
        createdAt: string;
        completedAt?: string | null;
        errorMessage?: string | null;
        resultMeta?: { rowCount?: number; definitionSlug?: string };
      }>) ?? [];
    },
  });

  if (isError) {
    return (
      <>
        <PageHeader title="Export Center" />
        <ErrorState onRetry={() => refetch()} />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Export Center"
        description="CSV export jobs from the Report Builder"
      />
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Recent exports</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : (
            <ul className="space-y-3 text-sm">
              {(data ?? []).map((job) => (
                <li key={job.id} className="flex flex-wrap items-center justify-between gap-2 border-b py-2">
                  <div>
                    <div className="font-medium">
                      {job.resultMeta?.definitionSlug ?? 'report'} · {job.format.toUpperCase()}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {formatDateTime(job.createdAt)}
                      {job.resultMeta?.rowCount != null ? ` · ${job.resultMeta.rowCount} rows` : ''}
                      {job.errorMessage ? ` · ${job.errorMessage}` : ''}
                    </div>
                  </div>
                  <StatusBadge status={job.status} />
                </li>
              ))}
              {!data?.length && <li className="text-muted-foreground">No export jobs yet — run Export CSV from Reports</li>}
            </ul>
          )}
        </CardContent>
      </Card>
    </>
  );
}
