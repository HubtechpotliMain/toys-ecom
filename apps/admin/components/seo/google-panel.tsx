'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Button } from '@repo/ui/button';
import { ErrorState } from '@/components/error-state';
import { seoApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

interface SourceStatus {
  configured: boolean;
  missing: string[];
}
interface SearchRow {
  key: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}
interface Opportunity {
  kind: 'low_ctr' | 'striking_distance' | 'declining' | 'growing';
  key: string;
  detail: string;
}
type Unavailable = { state: 'not_configured'; missing: string[] } | { state: 'error'; error: string };
interface Totals {
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export interface GoogleResponse {
  status: {
    serviceAccountEmail: string | null;
    searchConsole: SourceStatus;
    ga4: SourceStatus;
    pageSpeed: SourceStatus;
    merchantCenter: SourceStatus;
  };
  latest: {
    generatedAt: string;
    windows: { current: [string, string]; previous: [string, string] };
    searchConsole:
      | Unavailable
      | { state: 'ok'; site: string; current: Totals; previous: Totals; topPages: SearchRow[]; topQueries: SearchRow[]; pageOpportunities: Opportunity[]; queryOpportunities: Opportunity[] };
    ga4:
      | Unavailable
      | { state: 'ok'; organic: Record<string, number>; landingPages: Array<{ page: string; sessions: number; purchases: number; revenue: number }> };
    pageSpeed: Unavailable | { state: 'ok'; pages: Array<{ url: string; fieldData: Record<string, { p75: number; category: string }> | null; labPerformance: number | null }> };
  } | null;
}

const KIND_LABEL: Record<Opportunity['kind'], string> = {
  low_ctr: 'Seen often, rarely clicked',
  striking_distance: 'Just off page one',
  declining: 'Losing clicks',
  growing: 'Gaining clicks',
};

const pct = (n: number) => `${(n * 100).toFixed(1)}%`;

function Missing({ name, source }: { name: string; source: SourceStatus }) {
  return (
    <p>
      <span className="font-medium">{name}:</span>{' '}
      {source.configured ? <span className="text-green-700">connected</span> : <span className="text-muted-foreground">not connected. Missing: {source.missing.join(', ')}</span>}
    </p>
  );
}

function Unavail({ data }: { data: Unavailable }) {
  return (
    <p className="text-sm text-muted-foreground">
      {data.state === 'error' ? <span className="text-red-700">Last pull failed: {data.error}</span> : `Not connected. Missing: ${data.missing.join(', ')}.`}
    </p>
  );
}

export function GooglePanel() {
  const qc = useQueryClient();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: queryKeys.seo.google,
    queryFn: async () => (await seoApi.getGoogle()).data as GoogleResponse,
    staleTime: 60_000,
  });
  const sync = useMutation({
    mutationFn: async () => (await seoApi.syncGoogle()).data,
    onSuccess: () => void qc.invalidateQueries({ queryKey: queryKeys.seo.google }),
  });

  if (isError) return <ErrorState error={error} onRetry={() => refetch()} />;
  if (isLoading || !data) return <div className="h-48 animate-pulse rounded-lg bg-muted" />;

  const { status, latest } = data;
  const anyConfigured = status.searchConsole.configured || status.ga4.configured || status.pageSpeed.configured;
  const sc = latest?.searchConsole;
  const ga = latest?.ga4;
  const ps = latest?.pageSpeed;

  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader><CardTitle className="text-base">Google connections</CardTitle></CardHeader>
        <CardContent className="space-y-1 text-sm">
          <Missing name="Search Console" source={status.searchConsole} />
          <Missing name="Google Analytics 4" source={status.ga4} />
          <Missing name="PageSpeed / Chrome field data" source={status.pageSpeed} />
          <Missing name="Merchant Center" source={status.merchantCenter} />
          {status.serviceAccountEmail ? (
            <p className="text-xs text-muted-foreground">Service account: {status.serviceAccountEmail}. It needs read access in Search Console and GA4.</p>
          ) : null}
          <p className="text-xs text-muted-foreground">
            Setup steps are in docs/seo/GOOGLE_INTEGRATION_SETUP.md. No figure is shown for a source that is not connected.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Button size="sm" variant="outline" disabled={!anyConfigured || sync.isPending} onClick={() => sync.mutate()}>
              {sync.isPending ? 'Pulling data…' : 'Pull data now'}
            </Button>
            {latest ? <span className="text-xs text-muted-foreground">Last pull {new Date(latest.generatedAt).toLocaleString()}</span> : null}
            {sync.isError ? <span className="text-xs text-red-700">Pull failed.</span> : null}
          </div>
        </CardContent>
      </Card>

      {latest && sc ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">
              Search Console, {latest.windows.current[0]} to {latest.windows.current[1]}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {sc.state !== 'ok' ? (
              <Unavail data={sc} />
            ) : (
              <>
                <p>
                  <strong className="tabular-nums">{sc.current.clicks}</strong> clicks (previous period {sc.previous.clicks}),{' '}
                  <strong className="tabular-nums">{sc.current.impressions}</strong> impressions (previous {sc.previous.impressions}), click-through{' '}
                  {pct(sc.current.ctr)}, average position {sc.current.position.toFixed(1)}.
                </p>
                {[...sc.pageOpportunities, ...sc.queryOpportunities].length === 0 ? (
                  <p className="text-muted-foreground">Nothing stands out in this period.</p>
                ) : (
                  <ul className="divide-y">
                    {[...sc.pageOpportunities, ...sc.queryOpportunities].map((o, i) => (
                      <li key={`${o.kind}-${o.key}-${i}`} className="py-2">
                        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{KIND_LABEL[o.kind]}</p>
                        <p className="break-all font-medium">{o.key}</p>
                        <p className="text-xs text-muted-foreground">{o.detail}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </CardContent>
        </Card>
      ) : null}

      {latest && ga ? (
        <Card>
          <CardHeader><CardTitle className="text-sm">Organic traffic (GA4, organic search only)</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            {ga.state !== 'ok' ? (
              <Unavail data={ga} />
            ) : (
              <>
                <p>
                  {ga.organic.sessions ?? 0} sessions, {ga.organic.engagedSessions ?? 0} engaged, {ga.organic.addToCarts ?? 0} add-to-carts,{' '}
                  {ga.organic.ecommercePurchases ?? 0} purchases, revenue ₹{Math.round(ga.organic.purchaseRevenue ?? 0).toLocaleString('en-IN')}, conversion{' '}
                  {pct(ga.organic.conversionRate ?? 0)}.
                </p>
                <ul className="space-y-0.5 text-xs">
                  {ga.landingPages.slice(0, 10).map((l) => (
                    <li key={l.page} className="flex justify-between gap-3">
                      <span className="break-all">{l.page}</span>
                      <span className="shrink-0 tabular-nums text-muted-foreground">{l.sessions} sessions · {l.purchases} purchases</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </CardContent>
        </Card>
      ) : null}

      {latest && ps ? (
        <Card>
          <CardHeader><CardTitle className="text-sm">Core Web Vitals (mobile)</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            {ps.state !== 'ok' ? (
              <Unavail data={ps} />
            ) : (
              ps.pages.map((p) => (
                <div key={p.url}>
                  <p className="break-all font-medium">{p.url}</p>
                  {p.fieldData ? (
                    <p className="text-xs">
                      Real users, 75th percentile:{' '}
                      {Object.entries(p.fieldData)
                        .map(([k, v]) => `${k.replace(/_/g, ' ').toLowerCase()} ${v.p75} (${v.category.toLowerCase()})`)
                        .join(' · ')}
                    </p>
                  ) : (
                    <p className="text-xs text-muted-foreground">Google has too little real-user data for this URL yet.</p>
                  )}
                  <p className="text-xs text-muted-foreground">Lab score from one test run: {p.labPerformance ?? 'n/a'}. A lab score is not field data.</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
