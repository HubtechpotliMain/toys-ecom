'use client';

import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { qualityApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export default function QualityLighthousePage() {
  const { data, isError, refetch, isLoading } = useQuery({
    queryKey: queryKeys.quality.lighthouse,
    queryFn: async () => {
      const [perf, reports] = await Promise.all([
        qualityApi.performance(),
        qualityApi.reports({ suiteSlug: 'performance', limit: 20 }),
      ]);
      return {
        performance: perf.data as Record<string, unknown>,
        runs: (reports.data as Array<{
          id: string;
          status: string;
          passed: number;
          failed: number;
          report: Record<string, unknown> | null;
          createdAt: string;
        }>) ?? [],
      };
    },
  });

  if (isError) {
    return (
      <>
        <PageHeader title="Lighthouse" description="CI performance & a11y scores" />
        <ErrorState onRetry={() => refetch()} />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Lighthouse"
        description="Scores posted by LHCI → POST /quality/ci/lighthouse"
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Performance report</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            {isLoading ? '…' : JSON.stringify(data?.performance ?? {}, null, 0).slice(0, 120)}
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Recent performance suite runs</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {(data?.runs ?? []).map((r) => (
            <div key={r.id} className="border-b py-3">
              <div className="font-medium">
                {r.status} · passed {r.passed} · failed {r.failed}
              </div>
              {r.report ? (
                <pre className="mt-1 overflow-x-auto text-xs text-muted-foreground">
                  {JSON.stringify(r.report, null, 2)}
                </pre>
              ) : null}
              <div className="text-muted-foreground">{new Date(r.createdAt).toLocaleString()}</div>
            </div>
          ))}
          {!isLoading && !(data?.runs ?? []).length ? (
            <p className="text-muted-foreground">
              No Lighthouse runs yet. CI job <code>lighthouse</code> posts when{' '}
              <code>WEB_URL</code> secret is set.
            </p>
          ) : null}
        </CardContent>
      </Card>
    </>
  );
}
