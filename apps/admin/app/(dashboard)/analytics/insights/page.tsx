'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Button } from '@repo/ui/button';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { analyticsPlatformApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

const TYPES = [
  'executive_summary',
  'revenue',
  'customer',
  'marketing',
  'inventory',
] as const;

export default function AnalyticsInsightsPage() {
  const [type, setType] = useState<(typeof TYPES)[number]>('executive_summary');
  const qc = useQueryClient();

  const list = useQuery({
    queryKey: queryKeys.analyticsPlatform.insights,
    queryFn: async () => {
      const res = await analyticsPlatformApi.insights();
      return (res.data as Array<{
        id: string;
        insightType: string;
        title: string;
        summary: string;
        recommendations: Array<{ action: string; rationale?: string; priority?: string }>;
        feedback?: string | null;
        createdAt: string;
        model?: string | null;
        provider?: string | null;
      }>) ?? [];
    },
  });

  const generate = useMutation({
    mutationFn: () => analyticsPlatformApi.generateInsight({ insightType: type, days: 30 }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.analyticsPlatform.insights }),
  });

  const feedback = useMutation({
    mutationFn: ({ id, value }: { id: string; value: string }) =>
      analyticsPlatformApi.insightFeedback(id, { feedback: value }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.analyticsPlatform.insights }),
  });

  if (list.isError) {
    return (
      <>
        <PageHeader title="AI Insights" />
        <ErrorState onRetry={() => list.refetch()} />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="AI Insights"
        description="Executive summaries and recommendations via the AI Platform"
        actions={
          <div className="flex flex-wrap gap-2">
            {TYPES.map((t) => (
              <Button key={t} size="sm" variant={type === t ? 'default' : 'outline'} onClick={() => setType(t)}>
                {t.replace('_', ' ')}
              </Button>
            ))}
            <Button size="sm" onClick={() => generate.mutate()} disabled={generate.isPending}>
              {generate.isPending ? 'Generating…' : 'Generate'}
            </Button>
          </div>
        }
      />

      <div className="space-y-4">
        {(list.data ?? []).map((insight) => (
          <Card key={insight.id}>
            <CardHeader>
              <CardTitle className="text-base">
                {insight.title}{' '}
                <span className="text-xs font-normal text-muted-foreground">
                  · {insight.insightType}
                  {insight.provider ? ` · ${insight.provider}` : ''}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p>{insight.summary}</p>
              <ul className="list-disc space-y-1 pl-5">
                {(Array.isArray(insight.recommendations) ? insight.recommendations : []).map((r, i) => (
                  <li key={i}>
                    <span className="font-medium">{r.action}</span>
                    {r.rationale ? ` — ${r.rationale}` : ''}
                    {r.priority ? ` (${r.priority})` : ''}
                  </li>
                ))}
              </ul>
              <div className="flex gap-2 pt-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={feedback.isPending}
                  onClick={() => feedback.mutate({ id: insight.id, value: 'useful' })}
                >
                  Useful
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={feedback.isPending}
                  onClick={() => feedback.mutate({ id: insight.id, value: 'not_useful' })}
                >
                  Not useful
                </Button>
                {insight.feedback && (
                  <span className="self-center text-xs text-muted-foreground">Feedback: {insight.feedback}</span>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
        {!list.data?.length && !list.isLoading && (
          <p className="text-sm text-muted-foreground">No insights yet — generate one above.</p>
        )}
      </div>
    </>
  );
}
