'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Button } from '@repo/ui/button';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { cmsExperienceApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export default function CmsAnalyticsPage() {
  const [days, setDays] = useState(30);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.cms.analytics(days),
    queryFn: async () => {
      const res = await cmsExperienceApi.analytics(days);
      return res.data as {
        byType: Array<{ eventType: string; entityType: string; count: number }>;
        topPages: Array<{ entityId: string; views: number }>;
        days: number;
      };
    },
  });

  if (isError) return <ErrorState onRetry={() => refetch()} />;

  return (
    <>
      <PageHeader
        title="CMS Analytics"
        description="Content views, publish events, and engagement"
        actions={
          <div className="flex gap-2">
            {[7, 30, 90].map((d) => (
              <Button key={d} size="sm" variant={days === d ? 'default' : 'outline'} onClick={() => setDays(d)}>
                {d}d
              </Button>
            ))}
          </div>
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Events by type</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {(data?.byType ?? []).map((row) => (
                  <li key={`${row.eventType}-${row.entityType}`} className="flex justify-between border-b py-1">
                    <span>
                      {row.eventType} · {row.entityType}
                    </span>
                    <span className="font-medium">{Number(row.count)}</span>
                  </li>
                ))}
                {!data?.byType?.length && (
                  <li className="text-muted-foreground">No events yet</li>
                )}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Top pages (views)</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {(data?.topPages ?? []).map((row) => (
                <li key={row.entityId} className="flex justify-between border-b py-1 font-mono text-xs">
                  <span className="truncate">{row.entityId}</span>
                  <span>{Number(row.views)}</span>
                </li>
              ))}
              {!data?.topPages?.length && (
                <li className="text-muted-foreground">No page views tracked yet</li>
              )}
            </ul>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
