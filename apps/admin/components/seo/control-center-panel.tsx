'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Button } from '@repo/ui/button';
import { ErrorState } from '@/components/error-state';
import { seoApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@repo/ui/utils';
import { AiProviderHint } from '@/components/ai/ai-provider-hint';

type Severity = 'critical' | 'warning' | 'info';

interface Finding {
  id: string;
  severity: Severity;
  category: string;
  title: string;
  count: number;
  evidence: string;
  action: string;
  link: string;
  verification: 'database';
  samples: Array<{ id?: string; name: string; slug?: string; detail?: string }>;
}

interface Overview {
  generatedAt: string;
  scope: string;
  publishedProducts: number;
  findings: Finding[];
  ai: {
    enabled: boolean;
    providers: {
      openai: { configured: boolean; model: string };
      gemini: { configured: boolean; fastModel: string; smartModel: string };
      /** Absent on API versions before the Claude content service. */
      claude?: { configured: boolean; contentModel?: string; budgetUsd?: number };
    };
    last30Days: {
      success: number;
      errors: number;
      totalTokens: number;
      estimatedCostUsd: number;
      byModel: Array<{ provider: string; model: string; requests: number; estimatedCostUsd: number }>;
    };
  };
  jobs: { stuckPending: number; failed: number; pending: number };
  sources: Record<string, { status: string; note: string }>;
}

const SEVERITY_STYLE: Record<Severity, string> = {
  critical: 'bg-red-100 text-red-800',
  warning: 'bg-yellow-100 text-yellow-800',
  info: 'bg-blue-100 text-blue-800',
};

function FindingRow({ f }: { f: Finding }) {
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold capitalize', SEVERITY_STYLE[f.severity])}>
          {f.severity}
        </span>
        <p className="text-sm font-medium">{f.title}</p>
        <span className="text-xs tabular-nums text-muted-foreground">×{f.count}</span>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        Evidence: {f.evidence} <span className="opacity-70">(checked against stored data, not crawled)</span>
      </p>
      <p className="text-xs">Action: {f.action}</p>
      {f.samples.length > 0 && (
        <ul className="mt-1 space-y-0.5 text-xs">
          {f.samples.map((s, i) => (
            <li key={`${s.id ?? s.slug ?? s.name}-${i}`}>
              {s.id ? (
                <Link className="text-primary underline-offset-2 hover:underline" href={`/${f.category === 'categories' ? 'categories' : 'products'}/${s.id}`}>
                  {s.name}
                </Link>
              ) : (
                <span>{s.name}</span>
              )}
              {s.detail && <span className="ml-2 text-muted-foreground">{s.detail}</span>}
            </li>
          ))}
        </ul>
      )}
      <Button asChild variant="outline" size="sm" className="mt-2">
        <Link href={f.link}>Open</Link>
      </Button>
    </li>
  );
}

export function ControlCenterPanel() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: queryKeys.seo.controlCenter,
    queryFn: async () => (await seoApi.getControlCenter()).data as Overview,
    staleTime: 60_000,
  });

  if (isError) return <ErrorState error={error} onRetry={() => refetch()} />;
  if (isLoading || !data) return <div className="h-48 animate-pulse rounded-lg bg-muted" />;

  const { ai, jobs } = data;
  const critical = data.findings.filter((f) => f.severity === 'critical').length;

  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            SEO findings{' '}
            <span className="text-sm font-normal text-muted-foreground">
              {data.findings.length === 0
                ? '— none in stored data'
                : `— ${data.findings.length} (${critical} critical) across ${data.publishedProducts} published products`}
            </span>
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            {data.scope} Generated {new Date(data.generatedAt).toLocaleString()}.
          </p>
        </CardHeader>
        <CardContent>
          <ul className="divide-y">
            {data.findings.map((f) => (
              <FindingRow key={f.id} f={f} />
            ))}
          </ul>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-sm">AI status (last 30 days)</CardTitle></CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p>Kill switch: {ai.enabled ? 'AI enabled' : 'AI DISABLED'}</p>
            <p>
              Gemini: {ai.providers.gemini.configured ? `configured (${ai.providers.gemini.fastModel})` : 'not configured'}
            </p>
            <p>
              OpenAI: {ai.providers.openai.configured ? `configured (${ai.providers.openai.model})` : 'not configured'}
            </p>
            {ai.providers.claude ? (
              <p>
                Claude:{' '}
                {ai.providers.claude.configured
                  ? `configured (${ai.providers.claude.contentModel ?? 'default model'}, spend cap $${ai.providers.claude.budgetUsd ?? '?'})`
                  : 'not configured: set ANTHROPIC_API_KEY and AI_CLAUDE_ENABLED on the API and worker'}
              </p>
            ) : null}
            <p className="flex flex-wrap items-center gap-1">
              Admin SEO writer: <AiProviderHint task="seo" />
            </p>
            <p>
              Requests: {ai.last30Days.success} ok / {ai.last30Days.errors} failed ·{' '}
              {ai.last30Days.totalTokens.toLocaleString()} tokens · ≈ ${ai.last30Days.estimatedCostUsd} (estimate from a
              static rate table)
            </p>
            <p>
              Jobs: {jobs.pending} pending ({jobs.stuckPending} stuck), {jobs.failed} failed
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-sm">Data sources not connected</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            {Object.entries(data.sources).map(([key, s]) => (
              <p key={key}>
                <span className="font-medium capitalize">{key.replace(/([A-Z])/g, ' $1')}:</span> {s.status.replace(/_/g, ' ')}.{' '}
                <span className="text-muted-foreground">{s.note}</span>
              </p>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
