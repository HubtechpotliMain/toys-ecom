'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { qualityApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export default function QualityTestsPage() {
  const qc = useQueryClient();
  const suites = useQuery({
    queryKey: queryKeys.quality.tests,
    queryFn: async () => {
      const res = await qualityApi.tests();
      return (res.data as Array<{
        slug: string;
        name: string;
        suiteType: string;
        command?: string;
        module?: string;
      }>) ?? [];
    },
  });

  const reports = useQuery({
    queryKey: queryKeys.quality.reports(),
    queryFn: async () => {
      const res = await qualityApi.reports({ limit: 30 });
      return (res.data as Array<{
        id: string;
        suiteSlug: string;
        status: string;
        passed: number;
        failed: number;
        createdAt: string;
      }>) ?? [];
    },
  });

  const start = useMutation({
    mutationFn: (suiteSlug: string) => qualityApi.startRun({ suiteSlug }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['quality', 'reports'] });
    },
  });

  if (suites.isError || reports.isError) {
    return (
      <>
        <PageHeader title="Test Suites" description="Quality test registry" />
        <ErrorState onRetry={() => { suites.refetch(); reports.refetch(); }} />
      </>
    );
  }

  return (
    <>
      <PageHeader title="Test Suites" description="Unit · Integration · E2E · Security · Load" />
      <div className="mb-8 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Registered suites</CardTitle>
          </CardHeader>
          <CardContent className="max-h-[480px] space-y-3 overflow-y-auto text-sm">
            {(suites.data ?? []).map((s) => (
              <div key={s.slug} className="flex items-center justify-between gap-2 border-b py-2">
                <div>
                  <div className="font-medium">{s.name}</div>
                  <div className="text-xs text-muted-foreground">
                    {s.suiteType} · {s.slug}
                  </div>
                </div>
                <Button size="sm" variant="outline" onClick={() => start.mutate(s.slug)}>
                  Start
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent runs</CardTitle>
          </CardHeader>
          <CardContent className="max-h-[480px] space-y-2 overflow-y-auto text-sm">
            {(reports.data ?? []).map((r) => (
              <div key={r.id} className="border-b py-2">
                <div className="font-medium">
                  {r.suiteSlug} · {r.status}
                </div>
                <div className="text-muted-foreground">
                  ✓{r.passed} ✗{r.failed} · {new Date(r.createdAt).toLocaleString()}
                </div>
              </div>
            ))}
            {!reports.isLoading && !(reports.data ?? []).length ? (
              <p className="text-muted-foreground">No runs yet — CI will ingest results</p>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
