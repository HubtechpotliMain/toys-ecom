'use client';

import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { cxApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export default function CxBehaviorPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.cx.events({ limit: 40 }),
    queryFn: async () => {
      const res = await cxApi.listEvents({ limit: 40 });
      return res.data as Array<{
        id: string;
        eventType: string;
        userId: string | null;
        guestId: string | null;
        createdAt: string;
      }> | null;
    },
  });

  if (isError) return <ErrorState onRetry={() => refetch()} />;

  return (
    <>
      <PageHeader title="Behavior Analytics" description="Recent CX events driving personalization" />
      <Card>
        <CardHeader><CardTitle className="text-base">Recent Events</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {isLoading && <div className="h-24 animate-pulse rounded bg-muted" />}
          {(data ?? []).map((e) => (
            <div key={e.id} className="flex justify-between text-sm border-b py-2">
              <span className="font-medium">{e.eventType}</span>
              <span className="text-muted-foreground">
                {e.userId ? `user:${e.userId.slice(0, 8)}` : e.guestId ? `guest` : 'anon'} ·{' '}
                {new Date(e.createdAt).toLocaleString()}
              </span>
            </div>
          ))}
          {!isLoading && !(data?.length) && (
            <p className="text-sm text-muted-foreground">No CX events yet.</p>
          )}
        </CardContent>
      </Card>
    </>
  );
}
