'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@repo/ui/card';
import { authApi } from '@/lib/api';
import { useAuth } from '@/hooks/use-auth';
import { queryKeys } from '@/lib/query-keys';
import { LoadingRows } from '@/components/common/LoadingRows';

export function ActiveSessions() {
  const { token } = useAuth();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: queryKeys.sessions,
    queryFn: async () => {
      if (!token) return [];
      const res = await authApi.getSessions(token);
      return res.data ?? [];
    },
    enabled: !!token,
  });

  const revoke = useMutation({
    mutationFn: async (sessionId: string) => {
      if (!token) return;
      await authApi.revokeSession(sessionId, token);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.sessions }),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Active sessions</CardTitle>
        <CardDescription>Devices where you are currently signed in</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {isLoading && <LoadingRows rows={2} className="space-y-2" />}
        {data?.map((session) => (
          <div
            key={session.id}
            className="flex items-center justify-between rounded-lg border p-3 text-sm"
          >
            <div>
              <p className="font-medium">{session.userAgent?.slice(0, 60) ?? 'Unknown device'}</p>
              <p className="text-muted-foreground">{session.ipAddress ?? 'Unknown IP'}</p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => revoke.mutate(session.id)}
              disabled={revoke.isPending}
            >
              Revoke
            </Button>
          </div>
        ))}
        {!isLoading && data?.length === 0 && (
          <p className="text-sm text-muted-foreground">No active sessions</p>
        )}
      </CardContent>
    </Card>
  );
}
