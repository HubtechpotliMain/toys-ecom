'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { securityApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export default function SecurityFraudPage() {
  const qc = useQueryClient();
  const { data, isError, refetch, isLoading } = useQuery({
    queryKey: queryKeys.security.fraud('open'),
    queryFn: async () => {
      const res = await securityApi.fraud('open');
      return (res.data as Array<{
        id: string;
        signalType: string;
        riskScore: number;
        status: string;
        userId?: string;
        ipAddress?: string;
        details?: { reasons?: string[]; level?: string };
        createdAt: string;
      }>) ?? [];
    },
  });

  const resolve = useMutation({
    mutationFn: (id: string) => securityApi.resolveFraud(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['security', 'fraud'] }),
  });

  if (isError) {
    return (
      <>
        <PageHeader title="Fraud Dashboard" description="Risk signals from policy-driven engine" />
        <ErrorState onRetry={() => refetch()} />
      </>
    );
  }

  return (
    <>
      <PageHeader title="Fraud Dashboard" description="Coupon abuse, velocity, suspicious login" />
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Open signals {isLoading ? '…' : `(${data?.length ?? 0})`}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {(data ?? []).map((s) => (
            <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 border-b py-3 text-sm">
              <div>
                <div className="font-medium">
                  {s.signalType} · score {s.riskScore}
                  {s.details?.level ? ` (${s.details.level})` : ''}
                </div>
                <div className="text-muted-foreground">
                  {s.userId ?? '—'} · {s.ipAddress ?? '—'} · {new Date(s.createdAt).toLocaleString()}
                </div>
                {s.details?.reasons?.length ? (
                  <div className="mt-1 text-xs">{s.details.reasons.join(', ')}</div>
                ) : null}
              </div>
              <Button size="sm" onClick={() => resolve.mutate(s.id)}>Resolve</Button>
            </div>
          ))}
          {!isLoading && !(data ?? []).length ? (
            <p className="text-sm text-muted-foreground">No open fraud signals</p>
          ) : null}
        </CardContent>
      </Card>
    </>
  );
}
