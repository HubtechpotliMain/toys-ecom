'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Button } from '@repo/ui/button';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { analyticsPlatformApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

const TYPES = ['revenue', 'demand', 'inventory', 'sales'] as const;

export default function AnalyticsForecastsPage() {
  const [type, setType] = useState<(typeof TYPES)[number]>('revenue');
  const qc = useQueryClient();

  const latest = useQuery({
    queryKey: queryKeys.analyticsPlatform.forecastLatest(type),
    queryFn: async () => {
      const res = await analyticsPlatformApi.latestForecast(type);
      return res.data as {
        id: string;
        forecastType: string;
        horizonDays: number;
        model: string;
        summary: Record<string, unknown>;
        series: Array<{ date: string; actual?: number; predicted: number; lower: number; upper: number }>;
        generatedAt: string;
      } | null;
    },
  });

  const generate = useMutation({
    mutationFn: () =>
      analyticsPlatformApi.generateForecast({
        forecastType: type,
        horizonDays: 30,
        historyDays: 90,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.analyticsPlatform.forecastLatest(type) });
      void qc.invalidateQueries({ queryKey: queryKeys.analyticsPlatform.forecasts });
    },
  });

  if (latest.isError) {
    return (
      <>
        <PageHeader title="Forecasts" />
        <ErrorState onRetry={() => latest.refetch()} />
      </>
    );
  }

  const series = latest.data?.series ?? [];
  const predicted = series.filter((p) => p.actual == null);
  const summary = latest.data?.summary ?? {};

  return (
    <>
      <PageHeader
        title="Forecasts"
        description="Revenue, demand, inventory, and sales projections"
        actions={
          <div className="flex flex-wrap gap-2">
            {TYPES.map((t) => (
              <Button key={t} size="sm" variant={type === t ? 'default' : 'outline'} onClick={() => setType(t)}>
                {t}
              </Button>
            ))}
            <Button size="sm" onClick={() => generate.mutate()} disabled={generate.isPending}>
              {generate.isPending ? 'Generating…' : 'Generate'}
            </Button>
          </div>
        }
      />

      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Model</CardTitle>
          </CardHeader>
          <CardContent className="font-medium">{latest.data?.model ?? '—'}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Trend</CardTitle>
          </CardHeader>
          <CardContent className="font-medium">{String(summary.trend ?? '—')}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Predicted total</CardTitle>
          </CardHeader>
          <CardContent className="font-medium">{String(summary.predictedTotal ?? '—')}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Festival hint</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">{String(summary.festivalHint ?? '—')}</CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {type} forecast ({predicted.length} future points)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="mb-4 flex h-48 items-end gap-0.5">
            {series.slice(-60).map((p) => {
              const vals = series.map((x) => x.predicted);
              const max = Math.max(...vals, 1);
              const h = Math.max(4, Math.round((p.predicted / max) * 100));
              return (
                <div
                  key={`${p.date}-${p.actual ?? 'p'}`}
                  title={`${p.date}: ${p.predicted}`}
                  className={`flex-1 rounded-t ${p.actual != null ? 'bg-primary/80' : 'bg-amber-500/70'}`}
                  style={{ height: `${h}%` }}
                />
              );
            })}
            {!series.length && (
              <p className="text-sm text-muted-foreground">Generate a forecast to see the series</p>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            Blue = history · Amber = predicted · Generated{' '}
            {latest.data?.generatedAt ? new Date(latest.data.generatedAt).toLocaleString() : '—'}
          </p>
        </CardContent>
      </Card>
    </>
  );
}
