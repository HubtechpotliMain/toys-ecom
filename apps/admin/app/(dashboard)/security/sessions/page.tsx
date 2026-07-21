'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { securityApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

type SessionRow = {
  id: string;
  deviceName?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  createdAt?: string;
  expiresAt?: string;
};

export default function SecuritySessionsPage() {
  const [userId, setUserId] = useState('');
  const [adminId, setAdminId] = useState('');
  const [lookup, setLookup] = useState<{ type: 'customer' | 'admin'; id: string } | null>(null);
  const qc = useQueryClient();

  const { data, isError, refetch, isLoading, isFetching } = useQuery({
    queryKey: ['security', 'sessions', lookup],
    enabled: Boolean(lookup?.id),
    queryFn: async () => {
      if (!lookup) return [];
      const res =
        lookup.type === 'customer'
          ? await securityApi.sessionsCustomer(lookup.id)
          : await securityApi.sessionsAdmin(lookup.id);
      return (res.data as SessionRow[]) ?? [];
    },
  });

  const revoke = useMutation({
    mutationFn: (sessionId: string) => {
      if (!lookup) return Promise.reject(new Error('No user'));
      if (lookup.type === 'customer') {
        return securityApi.revokeCustomerSession(lookup.id, sessionId);
      }
      return Promise.reject(new Error('Use admin revoke via API'));
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['security', 'sessions'] }),
  });

  const forceLogout = useMutation({
    mutationFn: () => {
      if (!lookup || lookup.type !== 'customer') return Promise.reject(new Error('Customer only'));
      return securityApi.forceLogoutCustomer(lookup.id);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['security', 'sessions'] }),
  });

  return (
    <>
      <PageHeader title="Security Sessions" description="Inspect and revoke device sessions" />

      <div className="mb-6 flex flex-wrap gap-3">
        <Input
          placeholder="Customer user ID"
          value={userId}
          onChange={(e) => setUserId(e.target.value)}
          className="max-w-xs"
        />
        <Button
          type="button"
          onClick={() => userId.trim() && setLookup({ type: 'customer', id: userId.trim() })}
        >
          Load customer
        </Button>
        <Input
          placeholder="Admin user ID"
          value={adminId}
          onChange={(e) => setAdminId(e.target.value)}
          className="max-w-xs"
        />
        <Button
          type="button"
          variant="outline"
          onClick={() => adminId.trim() && setLookup({ type: 'admin', id: adminId.trim() })}
        >
          Load admin
        </Button>
        {lookup?.type === 'customer' ? (
          <Button type="button" variant="destructive" onClick={() => forceLogout.mutate()}>
            Force logout all
          </Button>
        ) : null}
      </div>

      {isError ? <ErrorState onRetry={() => refetch()} /> : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {lookup ? `${lookup.type} sessions` : 'Enter an ID to load sessions'}
            {isFetching ? '…' : ''}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {isLoading && lookup ? <p className="text-sm text-muted-foreground">Loading…</p> : null}
          {(data ?? []).map((s) => (
            <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 border-b py-2 text-sm">
              <div>
                <div className="font-mono text-xs">{s.id}</div>
                <div className="text-muted-foreground">
                  {s.ipAddress ?? '—'} · {s.deviceName ?? s.userAgent?.slice(0, 60) ?? '—'}
                </div>
              </div>
              {lookup?.type === 'customer' ? (
                <Button size="sm" variant="outline" onClick={() => revoke.mutate(s.id)}>
                  Revoke
                </Button>
              ) : null}
            </div>
          ))}
          {lookup && !isLoading && !(data ?? []).length ? (
            <p className="text-sm text-muted-foreground">No active sessions</p>
          ) : null}
        </CardContent>
      </Card>
    </>
  );
}
