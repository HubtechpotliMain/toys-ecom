'use client';

import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Badge } from '@repo/ui/badge';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { marketingApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export default function MarketingAbTestsPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.marketing.abTests,
    queryFn: async () => {
      const res = await marketingApi.listAbTests();
      return (res.data ?? []) as Array<{
        id: string;
        name: string;
        slug: string;
        testType: string;
        status: string;
        trafficSplit: number;
      }>;
    },
  });

  if (isError) return <ErrorState onRetry={() => refetch()} />;

  return (
    <>
      <PageHeader
        title="A/B Tests"
        description="Variant testing with winner detection and conversion tracking"
      />

      {isLoading ? (
        <div className="h-48 animate-pulse rounded-lg bg-muted" />
      ) : !data?.length ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            No A/B tests configured yet. Create tests via API to compare subject lines, CTAs, and coupon values.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {data.map((test) => (
            <Card key={test.id}>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base">{test.name}</CardTitle>
                <Badge variant={test.status === 'running' ? 'default' : 'outline'}>{test.status}</Badge>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">
                {test.testType} · {test.trafficSplit}% split · {test.slug}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
