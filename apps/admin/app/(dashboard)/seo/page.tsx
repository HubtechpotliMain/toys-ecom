'use client';

import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { seoApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export default function SeoPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.seo.config,
    queryFn: async () => {
      const res = await seoApi.get();
      return res.data as Record<string, unknown> | null;
    },
  });

  if (isError) {
    return (
      <>
        <PageHeader title="SEO" description="Manage site-wide SEO settings" />
        <ErrorState onRetry={() => refetch()} />
      </>
    );
  }

  if (isLoading) {
    return (
      <>
        <PageHeader title="SEO" description="Manage site-wide SEO settings" />
        <div className="animate-pulse h-64 rounded-lg bg-muted" />
      </>
    );
  }

  return (
    <>
      <PageHeader title="SEO" description="Manage site-wide SEO settings" />
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">SEO Configuration</CardTitle>
        </CardHeader>
        <CardContent>
          {data ? (
            <pre className="overflow-auto rounded-md bg-muted p-4 text-sm">
              {JSON.stringify(data, null, 2)}
            </pre>
          ) : (
            <p className="text-muted-foreground">No SEO configuration found.</p>
          )}
        </CardContent>
      </Card>
    </>
  );
}
