'use client';

import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { securityApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export default function SecurityAuditPage() {
  const { data, isError, refetch, isLoading } = useQuery({
    queryKey: queryKeys.security.audit(),
    queryFn: async () => {
      const res = await securityApi.audit({ limit: 100 });
      return (res.data as Array<{
        id: string;
        eventType: string;
        severity: string;
        actorType?: string;
        actorId?: string;
        ipAddress?: string;
        createdAt: string;
        payload?: Record<string, unknown>;
      }>) ?? [];
    },
  });

  if (isError) {
    return (
      <>
        <PageHeader title="Security Audit" description="Security platform event stream" />
        <ErrorState onRetry={() => refetch()} />
      </>
    );
  }

  return (
    <>
      <PageHeader title="Security Audit" description="Login, fraud, consent, and high-risk actions" />
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Recent events {isLoading ? '…' : `(${data?.length ?? 0})`}</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b text-muted-foreground">
                <th className="py-2 pr-3">Time</th>
                <th className="py-2 pr-3">Type</th>
                <th className="py-2 pr-3">Severity</th>
                <th className="py-2 pr-3">Actor</th>
                <th className="py-2">IP</th>
              </tr>
            </thead>
            <tbody>
              {(data ?? []).map((e) => (
                <tr key={e.id} className="border-b">
                  <td className="py-2 pr-3 whitespace-nowrap">{new Date(e.createdAt).toLocaleString()}</td>
                  <td className="py-2 pr-3 font-mono text-xs">{e.eventType}</td>
                  <td className="py-2 pr-3 capitalize">{e.severity}</td>
                  <td className="py-2 pr-3 font-mono text-xs">{e.actorType}:{e.actorId?.slice(0, 8) ?? '—'}</td>
                  <td className="py-2">{e.ipAddress ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!isLoading && !(data ?? []).length ? (
            <p className="py-4 text-sm text-muted-foreground">No security events yet</p>
          ) : null}
        </CardContent>
      </Card>
    </>
  );
}
