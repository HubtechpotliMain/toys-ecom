'use client';

import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Badge } from '@repo/ui/badge';
import { ErrorState } from '@/components/error-state';
import { searchPlatformApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

/** Search report from real logged events only; an unknown rate renders as "—", never 0%. */
export function DashboardTab() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: queryKeys.searchPlatform.analytics,
    queryFn: async () => {
      const res = await searchPlatformApi.getAnalytics();
      return res.data as {
        windowDays?: number;
        summary: {
          totalSearches: number;
          uniqueQueries: number;
          zeroResultRate: number | null;
          clickThroughRate?: number | null;
          addToCartRate?: number | null;
          purchaseRate?: number | null;
          trackedSearches?: number;
          topFiveClickRate?: number | null;
          reformulationRate?: number | null;
        };
        topSearches: Array<{ query: string; searches: number; clicks: number; zeroResults: number; ctr?: number | null }>;
        zeroResultSearches: Array<{ query: string; zeroResults: number }>;
        clickedNotPurchased?: Array<{ query: string; clicks: number; addToCart: number }>;
        latency?: Array<{ source: string; searches: number; p50: number | null; p95: number | null }>;
        trending: string[];
        recentLogs: Array<{ query: string; resultCount: number; latencyMs: number | null; createdAt: string }>;
      } | null;
    },
  });
  const { data: health } = useQuery({
    queryKey: [...queryKeys.searchPlatform.analytics, 'health'],
    queryFn: async () =>
      (await searchPlatformApi.getHealth()).data as {
        ok: boolean;
        status: string;
        ready?: boolean;
        documents?: number;
        circuitOpen?: boolean;
        latencyMs?: number;
      } | null,
    refetchInterval: 60_000,
  });

  if (isError) return <ErrorState error={error} onRetry={() => refetch()} />;
  if (isLoading) return <div className="animate-pulse h-64 rounded-lg bg-muted" />;

  // A rate with nothing to divide by is unknown, not 0%.
  const pct = (v: number | null | undefined) => (v == null ? '—' : `${v}%`);
  const s = data?.summary;
  const engine = !health
    ? { label: 'Checking…', tone: 'text-muted-foreground' }
    : health.ok && health.ready
      ? { label: `Meilisearch · ${health.documents ?? 0} products indexed`, tone: 'text-emerald-700' }
      : health.ok
        ? { label: 'Meilisearch reachable, index not ready — Postgres fallback in use', tone: 'text-amber-700' }
        : { label: 'Meilisearch unavailable — Postgres fallback in use', tone: 'text-destructive' };

  return (
    <div className="grid gap-6">
      <p className={`text-sm font-medium ${engine.tone}`} role="status">
        Search engine: {engine.label}
        {health?.circuitOpen ? ' (circuit open — retrying shortly)' : ''}
      </p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: `Searches (${data?.windowDays ?? 30}d)`, value: String(s?.totalSearches ?? 0) },
          { label: 'Unique queries', value: String(s?.uniqueQueries ?? 0) },
          { label: 'Zero-result rate', value: pct(s?.zeroResultRate) },
          { label: 'Click-through', value: pct(s?.clickThroughRate) },
          { label: 'Add-to-cart', value: pct(s?.addToCartRate) },
          { label: 'Purchase', value: pct(s?.purchaseRate) },
          { label: 'Clicked in the first 5', value: pct(s?.topFiveClickRate) },
          { label: 'Searched again within 60 s', value: pct(s?.reformulationRate) },
        ].map((m) => (
          <Card key={m.label}>
            <CardHeader><CardTitle className="text-sm font-medium text-muted-foreground">{m.label}</CardTitle></CardHeader>
            <CardContent><p className="text-3xl font-bold">{m.value}</p></CardContent>
          </Card>
        ))}
      </div>
      <p className="-mt-3 text-xs text-muted-foreground">
        The last two are counted over the {s?.trackedSearches ?? 0} searches that shoppers&apos; browsers reported seeing
        in this period. &quot;Clicked in the first 5&quot;: of searches with results, the share with a click on one of the
        first five. &quot;Searched again within 60 s&quot;: the share followed by a different search within a minute with
        no result opened; lower is better.
      </p>

      {!!data?.latency?.length && (
        <Card>
          <CardHeader><CardTitle className="text-base">Search latency (server, last 7 days)</CardTitle></CardHeader>
          <CardContent>
            <div className="divide-y text-sm">
              {data.latency.map((l) => (
                <div key={l.source} className="flex justify-between py-2">
                  <span className="font-medium">{l.source}</span>
                  <span className="text-muted-foreground">
                    {l.searches} searches · p50 {l.p50 ?? '—'} ms · p95 {l.p95 ?? '—'} ms
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {!!data?.clickedNotPurchased?.length && (
        <Card>
          <CardHeader><CardTitle className="text-base">Clicked but not purchased</CardTitle></CardHeader>
          <CardContent>
            <p className="mb-2 text-xs text-muted-foreground">Shoppers open results for these queries but do not buy — check relevance, price or stock.</p>
            <div className="divide-y text-sm">
              {data.clickedNotPurchased.map((r) => (
                <div key={r.query} className="flex justify-between py-2">
                  <span className="font-medium">{r.query}</span>
                  <span className="text-muted-foreground">{r.clicks} clicks · {r.addToCart} added to cart</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {!!data?.topSearches?.length && (
        <Card>
          <CardHeader><CardTitle className="text-base">Top Searches</CardTitle></CardHeader>
          <CardContent>
            <div className="divide-y">
              {data.topSearches.map((row) => (
                <div key={row.query} className="flex items-center justify-between py-2.5">
                  <span className="text-sm font-medium">{row.query}</span>
                  <div className="flex gap-4 text-xs text-muted-foreground">
                    <span>{row.searches} searches</span>
                    <span>{row.clicks} clicks</span>
                    {row.zeroResults > 0 && <span className="text-destructive">{row.zeroResults} zero</span>}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {!!data?.zeroResultSearches?.length && (
        <Card>
          <CardHeader><CardTitle className="text-base">Zero-Result Queries</CardTitle></CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {data.zeroResultSearches.map((z) => (
                <Badge key={z.query} variant="outline">{z.query} ({z.zeroResults})</Badge>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
