'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { WidgetShell } from '@/components/widgets/widget-shell';
import { WidgetErrorBoundary } from '@/components/widgets/widget-error-boundary';
import { TableSkeleton } from '@/components/skeletons';
import { qualityApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { useApi } from '@/lib/hooks/use-api';

function PerformanceSummaryWidget() {
  const { data, isLoading, isError, error, refetch } = useApi({
    queryKey: [...queryKeys.quality.lighthouse, 'performance'] as const,
    queryFn: async () => {
      const res = await qualityApi.performance();
      if (!res.success) throw new Error(res.error?.message ?? 'Failed to load performance');
      return res.data as Record<string, unknown>;
    },
  });

  return (
    <WidgetErrorBoundary name="Performance Summary" onReset={() => void refetch()}>
      <WidgetShell
        loading={isLoading}
        error={isError ? error : undefined}
        onRetry={() => void refetch()}
        skeleton={
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Performance report</CardTitle>
            </CardHeader>
            <CardContent><TableSkeleton rows={2} /></CardContent>
          </Card>
        }
      >
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Performance report</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            {JSON.stringify(data ?? {}, null, 0).slice(0, 120)}
          </CardContent>
        </Card>
      </WidgetShell>
    </WidgetErrorBoundary>
  );
}

function LighthouseRunsWidget() {
  const { data, isLoading, isError, error, refetch } = useApi({
    queryKey: [...queryKeys.quality.lighthouse, 'runs'] as const,
    queryFn: async () => {
      const res = await qualityApi.reports({ suiteSlug: 'performance', limit: 20 });
      if (!res.success) throw new Error(res.error?.message ?? 'Failed to load runs');
      return (res.data as Array<{
        id: string;
        status: string;
        passed: number;
        failed: number;
        report: Record<string, unknown> | null;
        createdAt: string;
      }>) ?? [];
    },
  });

  return (
    <WidgetErrorBoundary name="Lighthouse Runs" onReset={() => void refetch()}>
      <WidgetShell
        loading={isLoading}
        error={isError ? error : undefined}
        onRetry={() => void refetch()}
        isEmpty={!isLoading && !isError && (data ?? []).length === 0}
        emptyTitle="No Lighthouse runs yet"
        emptyDescription="CI job lighthouse posts when WEB_URL secret is set."
        skeleton={
          <Card>
            <CardHeader><CardTitle className="text-base">Recent performance suite runs</CardTitle></CardHeader>
            <CardContent><TableSkeleton rows={5} /></CardContent>
          </Card>
        }
      >
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent performance suite runs</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {(data ?? []).map((r) => (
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
          </CardContent>
        </Card>
      </WidgetShell>
    </WidgetErrorBoundary>
  );
}

export default function QualityLighthousePage() {
  return (
    <>
      <PageHeader
        title="Lighthouse"
        description="Scores posted by LHCI → POST /quality/ci/lighthouse"
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <PerformanceSummaryWidget />
      </div>
      <LighthouseRunsWidget />
    </>
  );
}
