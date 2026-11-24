'use client';

import { useState } from 'react';
import Link from 'next/link';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { ErrorState } from '@/components/error-state';
import { seoApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@repo/ui/utils';

type Band = 'excellent' | 'good' | 'needs_work' | 'poor';
type FixBy = 'staff-fact' | 'content' | 'media';

interface FailedCheck {
  key: string;
  group: string;
  label: string;
  points: number;
  fixBy: FixBy;
  fix: string;
}

export interface ProductQualityResponse {
  generatedAt: string;
  summary: {
    products: number;
    average: number;
    bands: Record<Band, number>;
    checks: Array<{ key: string; group: string; label: string; points: number; fixBy: FixBy; failing: number }>;
  };
  total: number;
  page: number;
  limit: number;
  items: Array<{ id: string; name: string; slug: string; score: number; band: Band; failed: FailedCheck[] }>;
}

const BAND_LABEL: Record<Band, string> = { excellent: 'Excellent (85+)', good: 'Good (70–84)', needs_work: 'Needs work (50–69)', poor: 'Poor (under 50)' };
const BAND_STYLE: Record<Band, string> = {
  excellent: 'bg-green-100 text-green-800',
  good: 'bg-blue-100 text-blue-800',
  needs_work: 'bg-yellow-100 text-yellow-800',
  poor: 'bg-red-100 text-red-800',
};
const FIX_BY_LABEL: Record<FixBy, string> = { 'staff-fact': 'Staff must enter', content: 'Can be drafted', media: 'Needs photos' };
const BANDS: Band[] = ['poor', 'needs_work', 'good', 'excellent'];

export function ProductQualityPanel() {
  const [band, setBand] = useState<Band | ''>('');
  const [missing, setMissing] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const params = { page, limit: 25, band: band || undefined, missing: missing || undefined, q: q.trim() || undefined };

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: queryKeys.seo.productQuality(params),
    queryFn: async () => (await seoApi.getProductQuality(params)).data as ProductQualityResponse,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });

  if (isError) return <ErrorState error={error} onRetry={() => refetch()} />;
  if (isLoading || !data) return <div className="h-48 animate-pulse rounded-lg bg-muted" />;

  const { summary } = data;
  const pages = Math.max(1, Math.ceil(data.total / data.limit));
  const pick = <T,>(set: (v: T) => void, v: T) => {
    set(v);
    setPage(1);
  };

  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Product quality{' '}
            <span className="text-sm font-normal text-muted-foreground">
              — average {summary.average} / 100 across {summary.products} published products
            </span>
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            Each point comes from a named check on stored product data. It is a checklist for staff, not a Google score. Facts
            such as barcode, brand, age and weight must be entered by a person; they are never generated.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {BANDS.map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => pick(setBand, band === b ? '' : b)}
                aria-pressed={band === b}
                className={cn('rounded-full px-3 py-1 text-xs font-semibold', BAND_STYLE[b], band === b && 'ring-2 ring-offset-1 ring-foreground/40')}
              >
                {summary.bands[b]} {BAND_LABEL[b]}
              </button>
            ))}
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">What is missing, most common first</p>
            <ul className="grid gap-1 sm:grid-cols-2">
              {summary.checks
                .filter((c) => c.failing > 0)
                .map((c) => (
                  <li key={c.key}>
                    <button
                      type="button"
                      onClick={() => pick(setMissing, missing === c.key ? '' : c.key)}
                      aria-pressed={missing === c.key}
                      className={cn(
                        'flex w-full items-center justify-between gap-2 rounded border px-2 py-1.5 text-left text-xs hover:bg-muted',
                        missing === c.key && 'border-foreground/50 bg-muted',
                      )}
                    >
                      <span>
                        {c.label} <span className="text-muted-foreground">· {FIX_BY_LABEL[c.fixBy]}</span>
                      </span>
                      <span className="tabular-nums font-semibold">{c.failing}</span>
                    </button>
                  </li>
                ))}
            </ul>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <span>
              {data.total} product{data.total === 1 ? '' : 's'}
              {band || missing || q ? ' match the filters' : ', lowest score first'}
            </span>
            <Input
              value={q}
              onChange={(e) => pick(setQ, e.target.value)}
              placeholder="Search by name"
              aria-label="Search products by name"
              className="h-8 w-56 text-xs"
            />
          </CardTitle>
        </CardHeader>
        <CardContent className={cn(isFetching && 'opacity-60')}>
          {data.items.length === 0 ? (
            <p className="text-sm text-muted-foreground">No products match.</p>
          ) : (
            <ul className="divide-y">
              {data.items.map((p) => (
                <li key={p.id} className="flex flex-wrap items-start gap-3 py-3">
                  <span className={cn('mt-0.5 w-10 shrink-0 rounded-full px-2 py-0.5 text-center text-xs font-semibold tabular-nums', BAND_STYLE[p.band])}>
                    {p.score}
                  </span>
                  <div className="min-w-0 flex-1">
                    <Link href={`/products/${p.id}`} className="text-sm font-medium text-primary underline-offset-2 hover:underline">
                      {p.name}
                    </Link>
                    {p.failed.length === 0 ? (
                      <p className="text-xs text-muted-foreground">Every check passes.</p>
                    ) : (
                      <ul className="mt-1 flex flex-wrap gap-1">
                        {p.failed.map((f) => (
                          <li key={f.key} title={f.fix} className="rounded bg-muted px-1.5 py-0.5 text-xs">
                            {f.label} <span className="text-muted-foreground">−{f.points}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {pages > 1 ? (
            <div className="mt-3 flex items-center justify-between text-xs">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
              <span className="tabular-nums">Page {page} of {pages}</span>
              <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
