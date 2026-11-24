'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Button } from '@repo/ui/button';
import { ErrorState } from '@/components/error-state';
import { seoApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@repo/ui/utils';

type Severity = 'critical' | 'high' | 'medium' | 'low';

export interface HealthIssue {
  id: string;
  severity: Severity;
  area: string;
  title: string;
  count: number;
  detail: string;
  fix: string;
  samples?: string[];
}

export interface HealthSnapshot {
  date: string;
  generatedAt: string;
  site: string;
  score: number;
  counts: Record<Severity, number>;
  issues: HealthIssue[];
  newIssueIds: string[];
  resolvedIds: string[];
  worsened: Array<{ id: string; title: string; from: number; to: number }>;
  checked: { pages: number; robots: boolean; sitemap: boolean; feed: boolean; catalogue: boolean };
  alerted: number;
}

export interface HealthResponse {
  latest: HealthSnapshot | null;
  history: Array<{ date: string; score: number; counts: Record<Severity, number> | null }>;
}

const SEVERITY_STYLE: Record<Severity, string> = {
  critical: 'bg-red-100 text-red-800',
  high: 'bg-orange-100 text-orange-800',
  medium: 'bg-yellow-100 text-yellow-800',
  low: 'bg-slate-100 text-slate-700',
};

const ORDER: Severity[] = ['critical', 'high', 'medium', 'low'];

/** Score per day as plain bars. Each bar's label carries the date and score. */
function ScoreTrend({ history }: { history: HealthResponse['history'] }) {
  if (history.length < 2) {
    return <p className="text-xs text-muted-foreground">The trend appears after the second daily run.</p>;
  }
  return (
    <div className="flex h-20 items-end gap-1" role="img" aria-label={`SEO health score for the last ${history.length} runs`}>
      {history.map((h) => (
        <div
          key={h.date}
          title={`${h.date}: ${h.score}`}
          className={cn('min-w-1 flex-1 rounded-t', h.score >= 80 ? 'bg-green-500' : h.score >= 50 ? 'bg-yellow-500' : 'bg-red-500')}
          style={{ height: `${Math.max(4, h.score)}%` }}
        />
      ))}
    </div>
  );
}

export function HealthPanel() {
  const qc = useQueryClient();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: queryKeys.seo.health,
    queryFn: async () => (await seoApi.getHealth()).data as HealthResponse,
    staleTime: 60_000,
  });

  const run = useMutation({
    mutationFn: async () => (await seoApi.runHealth()).data as { queued: boolean },
    // The run fetches pages slowly on purpose, so results arrive a minute or two later.
    onSuccess: () => setTimeout(() => void qc.invalidateQueries({ queryKey: queryKeys.seo.health }), 90_000),
  });

  if (isError) return <ErrorState error={error} onRetry={() => refetch()} />;
  if (isLoading || !data) return <div className="h-48 animate-pulse rounded-lg bg-muted" />;

  const latest = data.latest;
  const runButton = (
    <Button size="sm" variant="outline" onClick={() => run.mutate()} disabled={run.isPending || run.isSuccess}>
      {run.isSuccess ? 'Run started. Results in about two minutes' : run.isPending ? 'Starting…' : 'Run check now'}
    </Button>
  );

  if (!latest) {
    return (
      <Card>
        <CardHeader><CardTitle className="text-base">Daily SEO health</CardTitle></CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p>No health run has been stored yet. The check runs once a day on the worker.</p>
          {runButton}
          {run.isError ? <p className="text-xs text-red-700">Could not start the run.</p> : null}
        </CardContent>
      </Card>
    );
  }

  const isNew = new Set(latest.newIssueIds);
  const notChecked = [
    !latest.checked.catalogue && 'stored catalogue data',
    !latest.checked.robots && 'robots.txt',
    !latest.checked.sitemap && 'sitemap',
    !latest.checked.feed && 'Merchant feed',
    latest.checked.pages === 0 && 'rendered pages',
  ].filter(Boolean) as string[];

  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-3 text-base">
            Daily SEO health
            <span
              className={cn(
                'rounded-full px-2.5 py-0.5 text-sm font-semibold tabular-nums',
                latest.score >= 80 ? 'bg-green-100 text-green-800' : latest.score >= 50 ? 'bg-yellow-100 text-yellow-800' : 'bg-red-100 text-red-800',
              )}
            >
              {latest.score} / 100
            </span>
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            Run {new Date(latest.generatedAt).toLocaleString()} against {latest.site}. {latest.checked.pages} pages fetched one at
            a time. The score counts known problems; it is not a Google score.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2 text-xs">
            {ORDER.map((s) => (
              <span key={s} className={cn('rounded-full px-2 py-0.5 font-semibold capitalize', SEVERITY_STYLE[s])}>
                {latest.counts[s]} {s}
              </span>
            ))}
            <span className="rounded-full bg-blue-100 px-2 py-0.5 font-semibold text-blue-800">{latest.newIssueIds.length} new</span>
            <span className="rounded-full bg-green-100 px-2 py-0.5 font-semibold text-green-800">{latest.resolvedIds.length} resolved</span>
          </div>
          <ScoreTrend history={data.history} />
          {notChecked.length > 0 ? (
            <p className="text-xs text-orange-700">Not checked in this run: {notChecked.join(', ')}.</p>
          ) : null}
          <div className="flex flex-wrap items-center gap-3">
            {runButton}
            {run.isError ? <span className="text-xs text-red-700">Could not start the run.</span> : null}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-sm">Issues ({latest.issues.length})</CardTitle></CardHeader>
        <CardContent>
          {latest.issues.length === 0 ? (
            <p className="text-sm text-muted-foreground">No issues found in this run.</p>
          ) : (
            <ul className="divide-y">
              {latest.issues.map((i) => (
                <li key={i.id} className="py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold capitalize', SEVERITY_STYLE[i.severity])}>{i.severity}</span>
                    <p className="text-sm font-medium">{i.title}</p>
                    <span className="text-xs tabular-nums text-muted-foreground">×{i.count}</span>
                    {isNew.has(i.id) ? <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-semibold text-blue-800">new</span> : null}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{i.detail}</p>
                  <p className="text-xs">Fix: {i.fix}</p>
                  {i.samples?.length ? (
                    <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                      {i.samples.map((s) => (
                        <li key={s} className="break-all">{s}</li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {latest.worsened.length > 0 ? (
        <Card>
          <CardHeader><CardTitle className="text-sm">Getting worse since the last run</CardTitle></CardHeader>
          <CardContent>
            <ul className="space-y-1 text-sm">
              {latest.worsened.map((w) => (
                <li key={w.id}>
                  {w.title}: <span className="tabular-nums">{w.from} → {w.to}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
