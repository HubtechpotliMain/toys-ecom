'use client';

import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { settingsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export default function SettingsPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.settings.all,
    queryFn: async () => {
      const res = await settingsApi.get();
      return res.data as Record<string, unknown> | null;
    },
  });

  if (isError) {
    return (
      <>
        <PageHeader title="Settings" description="Configure store settings" />
        <ErrorState onRetry={() => refetch()} />
      </>
    );
  }

  if (isLoading) {
    return (
      <>
        <PageHeader title="Settings" description="Configure store settings" />
        <div className="animate-pulse h-64 rounded-lg bg-muted" />
      </>
    );
  }

  const settings = data ? Object.entries(data) : [];

  return (
    <>
      <PageHeader title="Settings" description="Configure store settings" />
      <div className="grid gap-6 md:grid-cols-2">
        {settings.length > 0 ? (
          settings.map(([key, value]) => (
            <Card key={key}>
              <CardHeader>
                <CardTitle className="text-lg capitalize">{key.replace(/_/g, ' ')}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">
                  {typeof value === 'object' ? JSON.stringify(value) : String(value)}
                </p>
              </CardContent>
            </Card>
          ))
        ) : (
          <Card className="md:col-span-2">
            <CardContent className="py-12 text-center text-muted-foreground">
              No settings configured yet.
            </CardContent>
          </Card>
        )}
      </div>
    </>
  );
}
