'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Button } from '@repo/ui/button';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { analyticsPlatformApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

type ReportDef = {
  id: string;
  slug: string;
  name: string;
  description?: string | null;
  config?: Record<string, unknown>;
};

export default function AnalyticsReportsPage() {
  const [selected, setSelected] = useState<string>('sales-summary');
  const [days, setDays] = useState(30);
  const qc = useQueryClient();

  const defs = useQuery({
    queryKey: queryKeys.analyticsPlatform.reports,
    queryFn: async () => {
      const res = await analyticsPlatformApi.reports();
      return (res.data as ReportDef[]) ?? [];
    },
  });

  const run = useQuery({
    queryKey: queryKeys.analyticsPlatform.reportRun(selected, days),
    queryFn: async () => {
      const res = await analyticsPlatformApi.runReport(selected, { days });
      return res.data as {
        columns: string[];
        rows: Array<Record<string, unknown>>;
        definition: { name: string; slug: string };
      };
    },
    enabled: !!selected,
  });

  const exportMut = useMutation({
    mutationFn: async () => {
      const def = defs.data?.find((d) => d.slug === selected || d.id === selected);
      if (!def) throw new Error('Select a report');
      return analyticsPlatformApi.createExport({
        reportDefinitionId: def.id,
        format: 'csv',
        params: { days },
      });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.analyticsPlatform.exports }),
  });

  if (defs.isError) {
    return (
      <>
        <PageHeader title="Report Builder" />
        <ErrorState onRetry={() => defs.refetch()} />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Report Builder"
        description="Configuration-driven reports — no hardcoded SQL in the UI"
        actions={
          <div className="flex gap-2">
            {[7, 30, 90].map((d) => (
              <Button key={d} size="sm" variant={days === d ? 'default' : 'outline'} onClick={() => setDays(d)}>
                {d}d
              </Button>
            ))}
            <Button
              size="sm"
              variant="outline"
              disabled={exportMut.isPending}
              onClick={() => exportMut.mutate()}
            >
              Export CSV
            </Button>
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Definitions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            {(defs.data ?? []).map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setSelected(d.slug)}
                className={`block w-full rounded-md px-2 py-1.5 text-left text-sm ${
                  selected === d.slug ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'
                }`}
              >
                {d.name}
              </button>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {run.data?.definition?.name ?? 'Report'} ({run.data?.rows?.length ?? 0} rows)
            </CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {run.isError ? (
              <ErrorState onRetry={() => run.refetch()} />
            ) : run.isLoading ? (
              <p className="text-sm text-muted-foreground">Running…</p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b">
                    {(run.data?.columns ?? []).map((c) => (
                      <th key={c} className="px-2 py-2 font-medium">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(run.data?.rows ?? []).map((row, i) => (
                    <tr key={i} className="border-b">
                      {(run.data?.columns ?? []).map((c) => (
                        <td key={c} className="px-2 py-1.5">
                          {String(row[c] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
