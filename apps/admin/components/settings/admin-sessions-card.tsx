'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Laptop, Loader2, Smartphone } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@repo/ui/card';
import {
  listAdminSessions,
  revokeAdminSession,
  revokeOtherAdminSessions,
  type AdminSessionSummary,
} from '@/lib/auth';

/** "Just now", "2 hours ago", "Yesterday" — relative time without a date lib. */
function relativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.round(diffMs / 60000);
  if (minutes < 2) return 'Just now';
  if (minutes < 60) return `${minutes} minutes ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
  const days = Math.round(hours / 24);
  if (days === 1) return 'Yesterday';
  if (days < 30) return `${days} days ago`;
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function isMobile(session: AdminSessionSummary): boolean {
  return ['Android', 'iOS', 'iPadOS'].includes(session.clientOs ?? '');
}

/**
 * Active device sessions.
 *
 * Each browser gets its own row: signing in on a laptop does not authenticate
 * a phone, and revoking one leaves the others alone. Revocation is enforced
 * server-side — the row is marked revoked and every subsequent request from
 * that device is rejected, rather than merely clearing a cookie.
 */
export function AdminSessionsCard() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['admin-sessions'],
    queryFn: listAdminSessions,
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['admin-sessions'] });

  const revokeOne = useMutation({ mutationFn: revokeAdminSession, onSuccess: invalidate });
  const revokeOthers = useMutation({ mutationFn: revokeOtherAdminSessions, onSuccess: invalidate });

  const sessions = data ?? [];
  const current = sessions.find((s) => s.current);
  const others = sessions.filter((s) => !s.current);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Active sessions</CardTitle>
        <CardDescription>
          Every browser and device signs in separately. A session stays valid for up to 180 days of
          use, and you can end any of them here at any time.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : null}

        {current ? (
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              This device
            </h3>
            <SessionRow session={current} />
          </div>
        ) : null}

        {others.length > 0 ? (
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Other sessions
            </h3>
            <div className="space-y-2">
              {others.map((session) => (
                <SessionRow
                  key={session.id}
                  session={session}
                  onRevoke={() => revokeOne.mutate(session.id)}
                  revoking={revokeOne.isPending && revokeOne.variables === session.id}
                />
              ))}
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => revokeOthers.mutate()}
              disabled={revokeOthers.isPending}
            >
              {revokeOthers.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
                  Signing out…
                </>
              ) : (
                'Sign out all other devices'
              )}
            </Button>
          </div>
        ) : (
          !isLoading && (
            <p className="text-sm text-muted-foreground">
              No other devices are signed in to this account.
            </p>
          )
        )}
      </CardContent>
    </Card>
  );
}

function SessionRow({
  session,
  onRevoke,
  revoking,
}: {
  session: AdminSessionSummary;
  onRevoke?: () => void;
  revoking?: boolean;
}) {
  const Icon = isMobile(session) ? Smartphone : Laptop;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3 text-sm">
      <div className="flex min-w-0 items-center gap-3">
        <Icon className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
        <div className="min-w-0">
          <p className="truncate font-medium">
            {session.deviceLabel ?? 'Unknown device'}
            {session.current ? (
              <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                Current
              </span>
            ) : null}
          </p>
          <p className="truncate text-muted-foreground">
            Last active {relativeTime(session.lastActivityAt)}
            {session.ipAddress ? ` · ${session.ipAddress}` : ''}
          </p>
        </div>
      </div>
      {onRevoke ? (
        <Button type="button" size="sm" variant="outline" onClick={onRevoke} disabled={revoking}>
          {revoking ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : 'Sign out'}
        </Button>
      ) : null}
    </div>
  );
}
