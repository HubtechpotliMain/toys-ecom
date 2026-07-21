'use client';

import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { cxApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export default function CxGiftFinderAdminPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.cx.analytics(30),
    queryFn: async () => {
      const res = await cxApi.getAnalytics(30);
      return res.data as { overview: { giftFinderSessions?: number }; metrics: { giftFinderUsage: number } } | null;
    },
  });

  if (isError) return <ErrorState onRetry={() => refetch()} />;

  return (
    <>
      <PageHeader title="Gift Finder Analytics" description="AI gift finder usage and conversion signals" />
      <Card>
        <CardHeader><CardTitle className="text-sm text-muted-foreground">Sessions (30d)</CardTitle></CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="h-8 w-16 animate-pulse rounded bg-muted" />
          ) : (
            <p className="text-3xl font-bold">{data?.metrics?.giftFinderUsage ?? 0}</p>
          )}
        </CardContent>
      </Card>
    </>
  );
}
