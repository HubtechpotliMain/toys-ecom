'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Button } from '@repo/ui/button';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { performanceApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

const BENCHMARKS = [
  { type: 'db_ping', label: 'Database Ping', desc: '10 SELECT 1 iterations' },
  { type: 'api_health', label: 'API Health', desc: 'Health endpoint latency' },
  { type: 'search_stress', label: 'Search Stress', desc: '5 search requests (100ms budget)' },
  { type: 'cache_warm', label: 'Cache Stats', desc: 'Namespace key counts' },
  { type: 'queue_drain', label: 'Queue Status', desc: 'All queue depths' },
] as const;

const LOAD_SCENARIOS = [
  { scenario: 'health_burst', label: 'Health Burst', desc: 'Concurrent /health (budget 200ms)' },
  { scenario: 'catalog_burst', label: 'Catalog Burst', desc: 'Categories/products/brands concurrent' },
  { scenario: 'search_burst', label: 'Search Burst', desc: 'Search under 100ms budget' },
  { scenario: 'mixed_burst', label: 'Mixed Burst', desc: 'Health + catalog + search mix' },
] as const;

export default function PerformanceBenchmarkPage() {
  const qc = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.performance.benchmarks,
    queryFn: async () => {
      const res = await performanceApi.benchmarks();
      return res.data as Array<{
        id: string;
        benchmarkType: string;
        status: string;
        durationMs: number | null;
        result: Record<string, unknown>;
        createdAt: string;
      }>;
    },
  });

  const run = useMutation({
    mutationFn: (type: string) => performanceApi.runBenchmark({ type }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.performance.benchmarks }),
  });

  const load = useMutation({
    mutationFn: (scenario: string) =>
      performanceApi.loadTest({ scenario, concurrency: 25, iterations: 50 }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.performance.benchmarks }),
  });

  if (isError) return <ErrorState onRetry={() => refetch()} />;

  return (
    <>
      <PageHeader
        title="Benchmarks & Load Tests"
        description="Micro-benchmarks and concurrent user simulations for regression gates"
      />

      <h2 className="mb-3 text-sm font-medium text-muted-foreground">Micro-benchmarks</h2>
      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {BENCHMARKS.map((b) => (
          <Card key={b.type}>
            <CardHeader>
              <CardTitle className="text-base">{b.label}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-muted-foreground">{b.desc}</p>
              <Button size="sm" disabled={run.isPending} onClick={() => run.mutate(b.type)}>
                Run
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>

      <h2 className="mb-3 text-sm font-medium text-muted-foreground">Concurrent load simulations (Phase 17.6)</h2>
      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {LOAD_SCENARIOS.map((s) => (
          <Card key={s.scenario}>
            <CardHeader>
              <CardTitle className="text-base">{s.label}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-muted-foreground">{s.desc}</p>
              <Button
                size="sm"
                variant="secondary"
                disabled={load.isPending}
                onClick={() => load.mutate(s.scenario)}
              >
                Stress test
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent Runs</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="space-y-3 text-sm">
            {(data ?? []).map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
                <span className="font-medium">{row.benchmarkType}</span>
                <span className={row.status === 'completed' ? 'text-green-600' : 'text-red-600'}>
                  {row.status}
                </span>
                <span>{row.durationMs ?? '—'}ms</span>
                <span className="text-muted-foreground">{new Date(row.createdAt).toLocaleString()}</span>
              </li>
            ))}
            {!isLoading && !data?.length && (
              <li className="text-muted-foreground">No benchmark runs yet.</li>
            )}
          </ul>
        </CardContent>
      </Card>
    </>
  );
}
