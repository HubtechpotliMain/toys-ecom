'use client';

import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { cxApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export default function CxPerformancePage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.cx.overview(30),
    queryFn: async () => {
      const [overview, analytics] = await Promise.all([
        cxApi.getOverview(30),
        cxApi.getAnalytics(30),
      ]);
      return {
        overview: overview.data as {
          profiles: number;
          recommendationImpressions: number;
          recommendationClicks: number;
          ctr: number;
        } | null,
        analytics: analytics.data as {
          metrics: { ctr: number; recommendationRevenue: number; wishlistGrowth: number };
        } | null,
      };
    },
  });

  if (isError) return <ErrorState onRetry={() => refetch()} />;

  return (
    <>
      <PageHeader title="CX Performance" description="Personalization score proxies and engagement KPIs" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Profiles', value: data?.overview?.profiles ?? 0 },
          { label: 'CTR', value: `${data?.analytics?.metrics?.ctr ?? data?.overview?.ctr ?? 0}%` },
          { label: 'Rec Revenue', value: `₹${Number(data?.analytics?.metrics?.recommendationRevenue ?? 0).toLocaleString('en-IN')}` },
          { label: 'Wishlist Items', value: data?.analytics?.metrics?.wishlistGrowth ?? 0 },
        ].map((s) => (
          <Card key={s.label}>
            <CardHeader><CardTitle className="text-sm text-muted-foreground">{s.label}</CardTitle></CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">{isLoading ? '—' : s.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </>
  );
}
