'use client';

import { useQuery } from '@tanstack/react-query';
import { Shield, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { PageHeader } from '@/components/page-header';
import { StatsCard } from '@/components/stats-card';
import { ErrorState } from '@/components/error-state';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { plmApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export default function ValidationDashboardPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.plm.validation(),
    queryFn: async () => {
      const res = await plmApi.validationDashboard();
      return res.data as {
        totalProducts: number;
        publishReady: number;
        blocked: number;
        needsAttention: number;
        topIssues: Array<{ label: string; count: number }>;
      };
    },
    staleTime: 60_000,
    retry: 1,
  });

  if (isError) {
    return (
      <>
        <PageHeader title="Validation Dashboard" description="Product readiness and publish gates" />
        <ErrorState onRetry={() => refetch()} />
      </>
    );
  }

  return (
    <>
      <PageHeader title="Validation Dashboard" description="Enterprise publish readiness across your catalog" />

      <div className="mb-6 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
        <StatsCard title="Total products" value={data?.totalProducts ?? '—'} icon={Shield} loading={isLoading} />
        <StatsCard title="Publish ready" value={data?.publishReady ?? '—'} icon={CheckCircle2} loading={isLoading} />
        <StatsCard title="Blocked" value={data?.blocked ?? '—'} icon={AlertTriangle} loading={isLoading} />
        <StatsCard title="Needs attention" value={data?.needsAttention ?? '—'} icon={AlertTriangle} loading={isLoading} />
      </div>

      <Card className="border-white/10 bg-white/5 backdrop-blur-md">
        <CardHeader><CardTitle>Top issues</CardTitle></CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Loading...</p>
          ) : (
            <ul className="space-y-2">
              {(data?.topIssues ?? []).map((issue) => (
                <li key={issue.label} className="flex items-center justify-between rounded-lg border border-white/10 px-4 py-2 text-sm">
                  <span>{issue.label}</span>
                  <span className="font-medium">{issue.count}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </>
  );
}
