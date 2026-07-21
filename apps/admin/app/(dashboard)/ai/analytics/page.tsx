'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { aiApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

type ProviderRow = {
  provider: string;
  requests: number;
  failures: number;
  avgLatencyMs: string;
  totalCost: string;
};

type FeatureRow = {
  module: string;
  feature: string;
  requests: number;
  failures: number;
  avgLatencyMs: string;
  totalCost: string;
};

type PromptRow = {
  promptSlug: string | null;
  promptVersion: number | null;
  requests: number;
  failures: number;
  avgLatencyMs: string;
  totalCost: string;
  cacheHits: number;
};

type DayRow = {
  day: string;
  requests: number;
  failures: number;
  totalCost: string;
};

type Overview = {
  requests: number;
  success: number;
  failures: number;
  totalTokens: number;
  totalCost: string;
  avgLatencyMs: string;
  p95LatencyMs: string;
  cacheHits: number;
  customerRequests: number;
};

type DashboardData = {
  overview: Overview;
  daily: DayRow[];
  byFeature: FeatureRow[];
  byPrompt: PromptRow[];
  byProvider: ProviderRow[];
  byModule: Array<{ module: string; cost: string; requests: number }>;
  health: {
    gateway: string;
    providers: Array<{ code: string; configured: boolean; enabled: boolean }>;
    cache: { enabled: boolean; responseCacheKeys: number; usingMemoryFallback: boolean };
  };
};

export default function AiAnalyticsPage() {
  const [days, setDays] = useState(30);

  const dashQ = useQuery({
    queryKey: queryKeys.ai.analytics(days),
    queryFn: async () => {
      const res = await aiApi.analytics(days);
      return res.data as DashboardData;
    },
  });

  const data = dashQ.data;

  return (
    <>
      <PageHeader
        title="AI Analytics"
        description="Usage, cost, prompt, provider, and customer AI metrics"
        actions={
          <div className="flex items-center gap-2">
            {[7, 14, 30, 90].map((d) => (
              <button
                key={d}
                onClick={() => setDays(d)}
                className={`rounded px-3 py-1 text-xs font-medium transition ${
                  days === d ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-accent'
                }`}
              >
                {d}d
              </button>
            ))}
            <Link href="/ai" className="ml-2 text-sm text-primary hover:underline">
              ← AI Platform
            </Link>
          </div>
        }
      />

      {dashQ.isError ? (
        <ErrorState onRetry={() => void dashQ.refetch()} />
      ) : (
        <>
          {/* Overview KPIs */}
          <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {([
              ['Requests', data?.overview.requests],
              ['Success', data?.overview.success],
              ['Failures', data?.overview.failures],
              ['Tokens', data?.overview.totalTokens?.toLocaleString()],
              ['Cost USD', data?.overview.totalCost ? `$${Number(data.overview.totalCost).toFixed(4)}` : null],
              ['Avg latency', data?.overview.avgLatencyMs ? `${Number(data.overview.avgLatencyMs).toFixed(0)} ms` : null],
              ['p95 latency', data?.overview.p95LatencyMs ? `${Number(data.overview.p95LatencyMs).toFixed(0)} ms` : null],
              ['Cache hits', data?.overview.cacheHits],
              ['Customer reqs', data?.overview.customerRequests],
              ['Cache keys', data?.health.cache.responseCacheKeys],
            ] as [string, unknown][]).map(([label, value]) => (
              <Card key={label}>
                <CardHeader className="pb-1"><CardTitle className="text-xs text-muted-foreground">{label}</CardTitle></CardHeader>
                <CardContent><p className="text-lg font-semibold">{String(value ?? '—')}</p></CardContent>
              </Card>
            ))}
          </div>

          {/* Daily trend */}
          {(data?.daily ?? []).length > 0 && (
            <section className="mb-8">
              <Card>
                <CardHeader><CardTitle className="text-base">Daily requests ({days}d)</CardTitle></CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b text-left text-muted-foreground">
                          <th className="py-2 pr-4">Day</th>
                          <th className="py-2 pr-4">Requests</th>
                          <th className="py-2 pr-4">Failures</th>
                          <th className="py-2">Cost USD</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data!.daily.map((row) => (
                          <tr key={row.day} className="border-b">
                            <td className="py-1.5 pr-4">{row.day}</td>
                            <td className="py-1.5 pr-4">{row.requests}</td>
                            <td className="py-1.5 pr-4">{row.failures}</td>
                            <td className="py-1.5">${Number(row.totalCost).toFixed(4)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </section>
          )}

          <div className="mb-8 grid gap-6 lg:grid-cols-2">
            {/* Prompt analytics */}
            <Card>
              <CardHeader><CardTitle className="text-base">Prompt analytics</CardTitle></CardHeader>
              <CardContent>
                {(data?.byPrompt ?? []).length ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b text-left text-muted-foreground">
                          <th className="py-1.5 pr-3">Prompt</th>
                          <th className="py-1.5 pr-3">v</th>
                          <th className="py-1.5 pr-3">Req</th>
                          <th className="py-1.5 pr-3">Err</th>
                          <th className="py-1.5 pr-3">Avg ms</th>
                          <th className="py-1.5">Cache</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data!.byPrompt.map((p) => (
                          <tr key={`${p.promptSlug ?? '-'}-${p.promptVersion ?? '-'}`} className="border-b">
                            <td className="py-1 pr-3 font-medium">{p.promptSlug ?? '(none)'}</td>
                            <td className="py-1 pr-3">{p.promptVersion ?? '—'}</td>
                            <td className="py-1 pr-3">{p.requests}</td>
                            <td className="py-1 pr-3">{p.failures}</td>
                            <td className="py-1 pr-3">{Number(p.avgLatencyMs).toFixed(0)}</td>
                            <td className="py-1">{p.cacheHits}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">No prompt data yet.</p>
                )}
              </CardContent>
            </Card>

            {/* Provider analytics */}
            <Card>
              <CardHeader><CardTitle className="text-base">Provider health ({days > 7 ? 7 : days}d)</CardTitle></CardHeader>
              <CardContent>
                {(data?.byProvider ?? []).length ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b text-left text-muted-foreground">
                          <th className="py-1.5 pr-3">Provider</th>
                          <th className="py-1.5 pr-3">Req</th>
                          <th className="py-1.5 pr-3">Err</th>
                          <th className="py-1.5 pr-3">Avg ms</th>
                          <th className="py-1.5">Cost</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data!.byProvider.map((p) => (
                          <tr key={p.provider} className="border-b">
                            <td className="py-1 pr-3 font-medium capitalize">{p.provider}</td>
                            <td className="py-1 pr-3">{p.requests}</td>
                            <td className="py-1 pr-3">
                              {p.failures ? (
                                <span className="text-destructive">{p.failures}</span>
                              ) : '0'}
                            </td>
                            <td className="py-1 pr-3">{Number(p.avgLatencyMs).toFixed(0)}</td>
                            <td className="py-1">${Number(p.totalCost).toFixed(4)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">No provider data yet.</p>
                )}
              </CardContent>
            </Card>

            {/* Feature breakdown */}
            <Card>
              <CardHeader><CardTitle className="text-base">By feature</CardTitle></CardHeader>
              <CardContent>
                {(data?.byFeature ?? []).length ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b text-left text-muted-foreground">
                          <th className="py-1.5 pr-3">Module/Feature</th>
                          <th className="py-1.5 pr-3">Req</th>
                          <th className="py-1.5 pr-3">Err</th>
                          <th className="py-1.5 pr-3">Avg ms</th>
                          <th className="py-1.5">Cost</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data!.byFeature.map((f) => (
                          <tr key={`${f.module}-${f.feature}`} className="border-b">
                            <td className="py-1 pr-3 font-medium">{f.module}/{f.feature}</td>
                            <td className="py-1 pr-3">{f.requests}</td>
                            <td className="py-1 pr-3">{f.failures}</td>
                            <td className="py-1 pr-3">{Number(f.avgLatencyMs).toFixed(0)}</td>
                            <td className="py-1">${Number(f.totalCost).toFixed(4)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">No feature data yet.</p>
                )}
              </CardContent>
            </Card>

            {/* Cost by module */}
            <Card>
              <CardHeader><CardTitle className="text-base">Cost by module</CardTitle></CardHeader>
              <CardContent>
                {(data?.byModule ?? []).length ? (
                  <ul className="space-y-2 text-sm">
                    {data!.byModule.map((m) => (
                      <li key={m.module} className="flex items-center justify-between">
                        <span className="capitalize">{m.module}</span>
                        <span className="text-muted-foreground">
                          {m.requests} req · <span className="font-medium">${Number(m.cost).toFixed(4)}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">No module cost data yet.</p>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Gateway health */}
          <section>
            <Card>
              <CardHeader><CardTitle className="text-base">Gateway & cache health</CardTitle></CardHeader>
              <CardContent className="flex flex-wrap gap-4 text-sm">
                <div>Status: <span className="font-medium capitalize">{data?.health.gateway ?? '—'}</span></div>
                <div>Cache: {data?.health.cache.enabled ? 'Enabled' : 'Disabled'}</div>
                <div>Cached responses: {data?.health.cache.responseCacheKeys ?? '—'}</div>
                {data?.health.cache.usingMemoryFallback && (
                  <div className="text-amber-600">In-memory fallback (Redis unavailable)</div>
                )}
                <div className="flex flex-wrap gap-2">
                  {(data?.health.providers ?? []).map((p) => (
                    <span key={p.code} className="flex items-center gap-1 text-xs">
                      <span className="capitalize">{p.code}</span>
                      <StatusBadge status={p.configured ? 'configured' : 'unconfigured'} />
                      <StatusBadge status={p.enabled ? 'enabled' : 'disabled'} />
                    </span>
                  ))}
                </div>
              </CardContent>
            </Card>
          </section>
        </>
      )}
    </>
  );
}
