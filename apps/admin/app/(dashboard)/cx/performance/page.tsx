'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { WidgetShell } from '@/components/widgets/widget-shell';
import { WidgetErrorBoundary } from '@/components/widgets/widget-error-boundary';
import { StatCardSkeleton } from '@/components/skeletons';
import { cxApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { useApi } from '@/lib/hooks/use-api';

function CxOverviewWidget() {
  const { data, isLoading, isError, error, refetch } = useApi({
    queryKey: queryKeys.cx.overview(30),
    queryFn: async () => {
      const res = await cxApi.getOverview(30);
      if (!res.success) throw new Error(res.error?.message ?? 'Failed to load overview');
      return res.data as {
        profiles: number;
        recommendationImpressions: number;
        recommendationClicks: number;
        ctr: number;
      };
    },
  });

  return (
    <WidgetErrorBoundary name="CX Overview" onReset={() => void refetch()}>
      <WidgetShell
        loading={isLoading}
        error={isError ? error : undefined}
        onRetry={() => void refetch()}
        skeleton={<StatCardSkeleton />}
        variant="inline"
      >
        <Card>
          <CardHeader><CardTitle className="text-sm text-muted-foreground">Profiles</CardTitle></CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{data?.profiles ?? 0}</p>
          </CardContent>
        </Card>
      </WidgetShell>
    </WidgetErrorBoundary>
  );
}

function CxAnalyticsWidget() {
  const { data, isLoading, isError, error, refetch } = useApi({
    queryKey: queryKeys.cx.analytics(30),
    queryFn: async () => {
      const res = await cxApi.getAnalytics(30);
      if (!res.success) throw new Error(res.error?.message ?? 'Failed to load analytics');
      return res.data as {
        metrics: { ctr: number; recommendationRevenue: number; wishlistGrowth: number };
      };
    },
  });

  const metrics = [
    { label: 'CTR', value: `${data?.metrics?.ctr ?? 0}%` },
    { label: 'Rec Revenue', value: `₹${Number(data?.metrics?.recommendationRevenue ?? 0).toLocaleString('en-IN')}` },
    { label: 'Wishlist Items', value: data?.metrics?.wishlistGrowth ?? 0 },
  ];

  return (
    <WidgetErrorBoundary name="CX Analytics" onReset={() => void refetch()}>
      <WidgetShell
        loading={isLoading}
        error={isError ? error : undefined}
        onRetry={() => void refetch()}
        skeleton={
          <div className="contents">
            {Array.from({ length: 3 }).map((_, i) => (
              <StatCardSkeleton key={i} />
            ))}
          </div>
        }
      >
        <div className="contents">
          {metrics.map((s) => (
            <Card key={s.label}>
              <CardHeader><CardTitle className="text-sm text-muted-foreground">{s.label}</CardTitle></CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">{s.value}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </WidgetShell>
    </WidgetErrorBoundary>
  );
}

export default function CxPerformancePage() {
  return (
    <>
      <PageHeader title="CX Performance" description="Personalization score proxies and engagement KPIs" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <CxOverviewWidget />
        <div className="contents">
          <CxAnalyticsWidget />
        </div>
      </div>
    </>
  );
}
