'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Monitor } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { authApi } from '@/lib/api';
import { useAuth } from '@/hooks/use-auth';
import { queryKeys } from '@/lib/query-keys';
import { AccountEmpty, Panel, Section } from './ui/primitives';
import { RowListSkeleton } from './ui/skeletons';

/**
 * A raw user-agent string is not a device name, so it is shown as secondary
 * metadata rather than as the row's title — and `break-all` so a long one
 * wraps inside the row instead of setting a min-content width wider than the
 * phone. Nothing here is parsed into a friendlier "iPhone · Chrome" label:
 * that would be a guess, and this is the screen where a wrong guess matters.
 */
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
    <Section title="Signed-in devices" description="Revoke anything you don't recognise.">
      {isLoading ? (
        <RowListSkeleton rows={2} />
      ) : !data?.length ? (
        <Panel>
          <AccountEmpty icon={Monitor} title="No other active sessions" />
        </Panel>
      ) : (
        <Panel>
          <ul className="divide-y divide-border/70">
            {data.map((session) => (
              <li key={session.id} className="flex min-w-0 items-start gap-3 px-4 py-3.5">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium tabular-nums text-foreground">
                    {session.ipAddress ?? 'Unknown IP'}
                  </p>
                  <p className="mt-0.5 break-all text-xs text-muted-foreground">
                    {session.userAgent ?? 'Unknown device'}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="shrink-0"
                  onClick={() => revoke.mutate(session.id)}
                  disabled={revoke.isPending}
                >
                  Revoke
                </Button>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </Section>
  );
}
