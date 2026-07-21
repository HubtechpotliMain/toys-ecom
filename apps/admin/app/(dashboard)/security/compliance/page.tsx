'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { securityApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export default function SecurityCompliancePage() {
  const qc = useQueryClient();
  const overview = useQuery({
    queryKey: queryKeys.security.compliance,
    queryFn: async () => {
      const res = await securityApi.compliance();
      return res.data as {
        frameworks: string[];
        pendingRequests: number;
        documents: Array<{ slug: string; title: string }>;
        pending: Array<{
          id: string;
          email: string;
          requestType: string;
          status: string;
          createdAt: string;
        }>;
      };
    },
  });

  const process = useMutation({
    mutationFn: async ({
      id,
      status,
      requestType,
    }: {
      id: string;
      status: 'completed' | 'rejected';
      requestType?: string;
    }) => {
      if (status === 'rejected') {
        return securityApi.processDataRequest(id, { status });
      }
      if (requestType === 'deletion') {
        return securityApi.hardDelete(id);
      }
      if (requestType === 'export') {
        return securityApi.completeExport(id);
      }
      return securityApi.processDataRequest(id, { status });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.security.compliance });
      qc.invalidateQueries({ queryKey: ['security', 'data-requests'] });
    },
  });

  if (overview.isError) {
    return (
      <>
        <PageHeader title="Compliance Center" description="GDPR / DPDP ready" />
        <ErrorState onRetry={() => overview.refetch()} />
      </>
    );
  }

  const data = overview.data;

  return (
    <>
      <PageHeader
        title="Compliance Center"
        description="Consent management, data export & account deletion requests"
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Frameworks</CardTitle>
          </CardHeader>
          <CardContent className="text-lg font-semibold">{data?.frameworks?.join(', ') ?? '—'}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Pending DSAR</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{data?.pendingRequests ?? 0}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Documents</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            {(data?.documents ?? []).map((d) => d.title).join(' · ') || '—'}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Data requests</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {(data?.pending ?? []).map((r) => (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 border-b py-3 text-sm">
              <div>
                <div className="font-medium">{r.requestType} · {r.email}</div>
                <div className="text-muted-foreground">{new Date(r.createdAt).toLocaleString()}</div>
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  onClick={() =>
                    process.mutate({
                      id: r.id,
                      status: 'completed',
                      requestType: r.requestType,
                    })
                  }
                >
                  {r.requestType === 'deletion' ? 'Hard delete' : 'Export & complete'}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => process.mutate({ id: r.id, status: 'rejected' })}
                >
                  Reject
                </Button>
              </div>
            </div>
          ))}
          {!overview.isLoading && !(data?.pending ?? []).length ? (
            <p className="text-sm text-muted-foreground">No pending data requests</p>
          ) : null}
        </CardContent>
      </Card>
    </>
  );
}
