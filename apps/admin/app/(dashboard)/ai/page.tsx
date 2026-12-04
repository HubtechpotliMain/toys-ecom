'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { aiApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { formatDateTime } from '@/lib/utils';

export default function AiPlatformPage() {
  const healthQ = useQuery({
    queryKey: queryKeys.ai.health,
    queryFn: async () => {
      const res = await aiApi.health();
      return res.data as {
        gateway: string;
        defaultProvider: string;
        openaiConfigured: boolean;
        stubAllowed: boolean;
        providers: Array<{ code: string; configured: boolean; enabled: boolean }>;
      };
    },
  });

  const usageQ = useQuery({
    queryKey: queryKeys.ai.usage(30),
    queryFn: async () => {
      const res = await aiApi.usage(30);
      return res.data as {
        requests: number;
        success: number;
        failures: number;
        totalTokens: number;
        totalCost: string;
        avgLatencyMs: string;
        cacheHits: number;
      };
    },
  });

  const costQ = useQuery({
    queryKey: queryKeys.ai.cost(30),
    queryFn: async () => {
      const res = await aiApi.cost(30);
      return res.data as {
        summary: { cacheHits: number };
        byModule: Array<{ module: string; cost: string; requests: number }>;
        byProvider: Array<{ provider: string; cost: string; cacheHits: number }>;
      };
    },
  });

  const cacheQ = useQuery({
    queryKey: queryKeys.ai.cache,
    queryFn: async () => {
      const res = await aiApi.cacheStats();
      return res.data as {
        enabled: boolean;
        ttlSeconds: number;
        responseCacheKeys: number;
        usingMemoryFallback: boolean;
      };
    },
  });

  const promptsQ = useQuery({
    queryKey: queryKeys.ai.prompts(),
    queryFn: async () => {
      const res = await aiApi.prompts();
      return (res.data as Array<{
        id: string;
        slug: string;
        name: string;
        module: string;
        status: string;
        description: string | null;
      }>) ?? [];
    },
  });

  const logsQ = useQuery({
    queryKey: queryKeys.ai.logs({ limit: 20 }),
    queryFn: async () => {
      const res = await aiApi.logs({ limit: 20 });
      return (res.data as Array<{
        id: string;
        correlationId: string;
        module: string;
        feature: string;
        provider: string;
        model: string | null;
        status: string;
        latencyMs: number | null;
        totalTokens: number | null;
        estimatedCost: string | null;
        promptSlug: string | null;
        error?: string | null;
        createdAt: string;
      }>) ?? [];
    },
  });

  const isError = healthQ.isError || usageQ.isError;
  const health = healthQ.data;
  const usage = usageQ.data;

  return (
    <>
      <PageHeader
        title="AI Platform"
        description="Enterprise AI Gateway — providers, prompts, usage, and request logs"
      />

      {isError ? (
        <ErrorState onRetry={() => { void healthQ.refetch(); void usageQ.refetch(); }} />
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Gateway</CardTitle></CardHeader>
              <CardContent><p className="text-2xl font-semibold capitalize">{health?.gateway ?? '—'}</p></CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Default provider</CardTitle></CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold">{health?.defaultProvider ?? '—'}</p>
                <Link href="/ai/settings" className="text-sm text-primary hover:underline">
                  Admin content (Claude or OpenAI): AI Settings →
                </Link>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">OpenAI</CardTitle></CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold">{health?.openaiConfigured ? 'Configured' : 'Missing key'}</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Stub fallback</CardTitle></CardHeader>
              <CardContent><p className="text-2xl font-semibold">{health?.stubAllowed ? 'Allowed' : 'Off'}</p></CardContent>
            </Card>
          </div>

          <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              ['Requests (30d)', usage?.requests],
              ['Success', usage?.success],
              ['Failures', usage?.failures],
              ['Tokens', usage?.totalTokens],
              ['Est. cost USD', usage?.totalCost],
            ].map(([label, value]) => (
              <Card key={String(label)}>
                <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">{label}</CardTitle></CardHeader>
                <CardContent><p className="text-xl font-semibold">{value ?? '—'}</p></CardContent>
              </Card>
            ))}
          </div>

          <section className="mb-8 grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Cache</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <p>Enabled: {cacheQ.data?.enabled ? 'Yes' : 'No'}</p>
                <p>TTL: {cacheQ.data?.ttlSeconds ?? '—'}s</p>
                <p>Cached responses: {cacheQ.data?.responseCacheKeys ?? '—'}</p>
                <p>Cache hits (30d): {usage?.cacheHits ?? costQ.data?.summary?.cacheHits ?? '—'}</p>
                {cacheQ.data?.usingMemoryFallback ? (
                  <p className="text-amber-600">Using in-memory fallback (Redis unavailable)</p>
                ) : null}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">Cost by provider</CardTitle>
                  <Link href="/ai/jobs" className="text-sm text-primary hover:underline">Jobs →</Link>
                </div>
              </CardHeader>
              <CardContent>
                {(costQ.data?.byProvider ?? []).length ? (
                  <ul className="space-y-2 text-sm">
                    {costQ.data!.byProvider.map((row) => (
                      <li key={row.provider} className="flex justify-between">
                        <span className="capitalize">{row.provider}</span>
                        <span>${Number(row.cost).toFixed(4)} ({row.cacheHits} cache hits)</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">No cost data yet.</p>
                )}
              </CardContent>
            </Card>
          </section>

          <section className="mb-8">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-semibold">AI services</h2>
              <Link href="/ai/services" className="text-sm text-primary hover:underline">Open services →</Link>
            </div>
          </section>

          <section className="mb-8">
            <h2 className="mb-3 text-lg font-semibold">Providers</h2>
            <div className="grid gap-3 md:grid-cols-3">
              {(health?.providers ?? []).map((p) => (
                <Card key={p.code}>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base capitalize">{p.code}</CardTitle>
                  </CardHeader>
                  <CardContent className="flex gap-2 text-sm">
                    <StatusBadge status={p.configured ? 'configured' : 'unconfigured'} />
                    <StatusBadge status={p.enabled ? 'enabled' : 'disabled'} />
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>

          <section className="mb-8">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-semibold">Prompt library</h2>
              <Link href="/ai/prompts" className="text-sm text-primary hover:underline">Manage prompts →</Link>
            </div>
            <Card>
              <CardContent className="pt-6">
                {(promptsQ.data ?? []).length ? (
                  <ul className="space-y-3 text-sm">
                    {promptsQ.data!.map((p) => (
                      <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 border-b pb-3 last:border-0">
                        <div>
                          <p className="font-medium">{p.name}</p>
                          <p className="text-muted-foreground">{p.slug} · {p.module}</p>
                        </div>
                        <StatusBadge status={p.status} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">No prompts seeded yet. Run migrations.</p>
                )}
              </CardContent>
            </Card>
          </section>

          <section className="mb-8">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-semibold">Recent request logs</h2>
              <Link href="/ai" className="text-sm text-primary hover:underline">Refresh via reload</Link>
            </div>
            <Card>
              <CardContent className="pt-6">
                {(logsQ.data ?? []).length ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b text-left text-muted-foreground">
                          <th className="py-2 pr-3">When</th>
                          <th className="py-2 pr-3">Module</th>
                          <th className="py-2 pr-3">Prompt</th>
                          <th className="py-2 pr-3">Provider</th>
                          <th className="py-2 pr-3">Status</th>
                          <th className="py-2 pr-3">Latency</th>
                          <th className="py-2">Tokens</th>
                        </tr>
                      </thead>
                      <tbody>
                        {logsQ.data!.map((log) => (
                          <tr key={log.id} className="border-b">
                            <td className="py-2 pr-3 whitespace-nowrap">{formatDateTime(log.createdAt)}</td>
                            <td className="py-2 pr-3">{log.module}/{log.feature}</td>
                            <td className="py-2 pr-3">{log.promptSlug ?? '—'}</td>
                            <td className="py-2 pr-3">{log.provider}</td>
                            <td className="py-2 pr-3">
                              <StatusBadge status={log.status} />
                              {log.error ? (
                                <p className="mt-1 max-w-xs break-words text-xs text-red-700">{log.error.slice(0, 240)}</p>
                              ) : null}
                            </td>
                            <td className="py-2 pr-3">{log.latencyMs != null ? `${log.latencyMs}ms` : '—'}</td>
                            <td className="py-2">{log.totalTokens ?? '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">No AI requests logged yet.</p>
                )}
              </CardContent>
            </Card>
          </section>

          <p className="text-sm text-muted-foreground">
            Avg latency (30d): {usage?.avgLatencyMs ? `${Number(usage.avgLatencyMs).toFixed(0)} ms` : '—'} · Phase 10.3 infrastructure
          </p>
        </>
      )}
    </>
  );
}
