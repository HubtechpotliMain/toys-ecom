'use client';

import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { cxApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export default function CxWishlistAnalyticsPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.cx.overview(30),
    queryFn: async () => {
      const res = await cxApi.getOverview(30);
      return res.data as { wishlistItems: number } | null;
    },
  });

  if (isError) return <ErrorState onRetry={() => refetch()} />;

  return (
    <>
      <PageHeader title="Wishlist Analytics" description="Wishlist growth and engagement" />
      <Card>
        <CardHeader><CardTitle className="text-sm text-muted-foreground">Total Wishlist Items</CardTitle></CardHeader>
        <CardContent>
          <p className="text-3xl font-bold">{isLoading ? '—' : data?.wishlistItems ?? 0}</p>
        </CardContent>
      </Card>
    </>
  );
}
