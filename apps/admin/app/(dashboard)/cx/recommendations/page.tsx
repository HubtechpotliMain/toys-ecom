'use client';

import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { cxApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export default function CxRecommendationsPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.cx.analytics(30),
    queryFn: async () => {
      const res = await cxApi.getAnalytics(30);
      return res.data as {
        overview: { ctr: number; recommendationRevenue: number; conversions: number };
        byBlock: Array<{ date: string; block: string; impressions: number; clicks: number; revenue: string }>;
        metrics: { ctr: number; recommendationRevenue: number };
      } | null;
    },
  });

  if (isError) return <ErrorState onRetry={() => refetch()} />;

  return (
    <>
      <PageHeader title="Recommendation Performance" description="CTR, revenue, and block-level metrics" />
      <div className="grid gap-4 sm:grid-cols-3 mb-6">
        <Card>
          <CardHeader><CardTitle className="text-sm text-muted-foreground">CTR</CardTitle></CardHeader>
          <CardContent><p className="text-3xl font-bold">{isLoading ? '—' : `${data?.metrics?.ctr ?? 0}%`}</p></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-sm text-muted-foreground">Rec Revenue</CardTitle></CardHeader>
          <CardContent><p className="text-3xl font-bold">₹{Number(data?.metrics?.recommendationRevenue ?? 0).toLocaleString('en-IN')}</p></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-sm text-muted-foreground">Conversions</CardTitle></CardHeader>
          <CardContent><p className="text-3xl font-bold">{data?.overview?.conversions ?? 0}</p></CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader><CardTitle className="text-base">By Block (30d)</CardTitle></CardHeader>
        <CardContent>
          <div className="space-y-2">
            {(data?.byBlock ?? []).slice(0, 20).map((row, i) => (
              <div key={`${row.date}-${row.block}-${i}`} className="flex justify-between text-sm border-b py-2">
                <span>{row.block}</span>
                <span className="text-muted-foreground">{row.impressions} imp · {row.clicks} clicks</span>
              </div>
            ))}
            {!isLoading && !(data?.byBlock?.length) && (
              <p className="text-sm text-muted-foreground">No recommendation rollups yet.</p>
            )}
          </div>
        </CardContent>
      </Card>
    </>
  );
}
