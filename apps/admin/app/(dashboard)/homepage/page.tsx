'use client';

import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { homepageApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export default function HomepagePage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.homepage.config,
    queryFn: async () => {
      const res = await homepageApi.get();
      return res.data as Record<string, unknown> | null;
    },
  });

  if (isError) {
    return (
      <>
        <PageHeader title="Homepage" description="Configure homepage sections and content" />
        <ErrorState onRetry={() => refetch()} />
      </>
    );
  }

  if (isLoading) {
    return (
      <>
        <PageHeader title="Homepage" description="Configure homepage sections and content" />
        <div className="animate-pulse h-64 rounded-lg bg-muted" />
      </>
    );
  }

  const sections = data ? Object.keys(data) : [];

  return (
    <>
      <PageHeader title="Homepage" description="Configure homepage sections and content" />
      <div className="grid gap-6 md:grid-cols-2">
        {sections.length > 0 ? (
          sections.map((section) => (
            <Card key={section}>
              <CardHeader>
                <CardTitle className="text-lg capitalize">{section.replace(/_/g, ' ')}</CardTitle>
              </CardHeader>
              <CardContent>
                <pre className="overflow-auto rounded-md bg-muted p-4 text-xs">
                  {JSON.stringify(data?.[section], null, 2)}
                </pre>
              </CardContent>
            </Card>
          ))
        ) : (
          <Card>
            <CardContent className="py-12 text-center text-muted-foreground">
              No homepage configuration found. Configure sections via the API.
            </CardContent>
          </Card>
        )}
      </div>
    </>
  );
}
