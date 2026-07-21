'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { securityApi } from '@/lib/api';

export default function PenTestPage() {
  const qc = useQueryClient();
  const { data, isError, refetch, isLoading } = useQuery({
    queryKey: ['security', 'pen-test'],
    queryFn: async () => {
      const res = await securityApi.penTest();
      return res.data as {
        total: number;
        byStatus: Record<string, number>;
        owaspCoverage: number;
        items: Array<{
          id: string;
          category: string;
          title: string;
          owaspId?: string;
          status: string;
          notes?: string;
        }>;
      };
    },
  });

  const update = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      securityApi.updatePenTest(id, { status }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['security', 'pen-test'] }),
  });

  const testAlert = useMutation({
    mutationFn: () => securityApi.testAlert({ title: 'Pen-test alert ping', severity: 'high' }),
  });

  if (isError) {
    return (
      <>
        <PageHeader title="Pen Test Checklist" description="OWASP continuous validation" />
        <ErrorState onRetry={() => refetch()} />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Pen Test & OWASP"
        description="Scheduled checklist automation + alert channel test"
      />
      <div className="mb-4 flex flex-wrap gap-3 text-sm">
        <span>Total: {data?.total ?? '—'}</span>
        <span>OWASP tagged: {data?.owaspCoverage ?? '—'}</span>
        <Button size="sm" variant="outline" onClick={() => testAlert.mutate()}>
          Test Slack/Webhook alert
        </Button>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Checklist {isLoading ? '…' : ''}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {(data?.items ?? []).map((item) => (
            <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 border-b py-3 text-sm">
              <div>
                <div className="font-medium">{item.title}</div>
                <div className="text-muted-foreground">
                  {item.category}
                  {item.owaspId ? ` · ${item.owaspId}` : ''} · {item.status}
                </div>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => update.mutate({ id: item.id, status: 'pass' })}>
                  Pass
                </Button>
                <Button size="sm" variant="outline" onClick={() => update.mutate({ id: item.id, status: 'fail' })}>
                  Fail
                </Button>
                <Button size="sm" onClick={() => update.mutate({ id: item.id, status: 'mitigated' })}>
                  Mitigated
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </>
  );
}
