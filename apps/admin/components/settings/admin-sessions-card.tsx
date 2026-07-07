'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@repo/ui/card';
import { listAdminSessions, revokeAdminSession } from '@/lib/auth';

export function AdminSessionsCard() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['admin-sessions'],
    queryFn: listAdminSessions,
  });

  const revoke = useMutation({
    mutationFn: revokeAdminSession,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-sessions'] }),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Active sessions</CardTitle>
        <CardDescription>Devices signed in to the admin panel</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {isLoading && <p className="text-sm text-muted-foreground">Loading...</p>}
        {data?.map((session) => (
          <div key={session.id} className="flex items-center justify-between rounded border p-3 text-sm">
            <div>
              <p>{session.userAgent?.slice(0, 50) ?? 'Unknown'}</p>
              <p className="text-muted-foreground">{session.ipAddress}</p>
            </div>
            <Button size="sm" variant="outline" onClick={() => revoke.mutate(session.id)}>
              Revoke
            </Button>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
