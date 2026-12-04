'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { ErrorState } from '@/components/error-state';
import { altGalleryApi } from '@/lib/api/alt-gallery';
import { saveBlob } from '@/lib/api/transfer';
import { getQueryErrorMessage } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';
import { PROVIDER_LABEL } from '@/lib/api/ai-provider';
import { ISSUE_LABEL } from './alt-review-card';
import { usd } from './alt-progress-strip';

/** Every photo the model flagged, grouped by issue; Merchant Center blockers first. */
export function AltQualityReport() {
  const q = useQuery({ queryKey: queryKeys.ai.altGallery.quality, queryFn: altGalleryApi.quality, staleTime: 60_000 });
  const [csvError, setCsvError] = useState<string | null>(null);
  const download = async () => {
    try {
      setCsvError(null);
      saveBlob(await altGalleryApi.qualityCsv(), `image-quality-${new Date().toISOString().slice(0, 10)}.csv`);
    } catch (err) {
      setCsvError(getQueryErrorMessage(err));
    }
  };
  if (q.isError) return <ErrorState message="Could not load the image quality report." error={q.error} onRetry={() => void q.refetch()} />;
  const groups = q.data ?? [];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-muted-foreground">Photos to reshoot or replace. Google Merchant Center often rejects watermarked photos and photos with promotional text, so those come first.</p>
        <Button size="sm" variant="outline" className="ml-auto" onClick={() => void download()} disabled={!groups.length}>
          Download CSV
        </Button>
      </div>
      {csvError && <p className="text-sm text-red-700">{csvError}</p>}
      {!groups.length && !q.isLoading && <p className="rounded-lg border p-6 text-center text-muted-foreground">No photo issues reported yet.</p>}
      {groups.map((g) => (
        <Card key={g.issue}>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              {ISSUE_LABEL[g.issue] ?? g.issue} <span className="text-sm font-normal text-muted-foreground">({g.count})</span>
              {g.merchantCenterRisk && <span className="rounded bg-red-100 px-2 py-0.5 text-xs font-medium text-red-800">Merchant Center risk</span>}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
              {g.images.slice(0, 60).map((i) => (
                <li key={`${i.productId}-${i.position}-${i.imageUrl}`} className="text-xs">
                  <a href={i.imageUrl} target="_blank" rel="noreferrer" aria-label={`Open photo ${i.position} of ${i.productName}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- flagged catalogue photo */}
                    <img src={i.imageUrl} alt="" loading="lazy" className="aspect-square w-full rounded border bg-muted object-contain" />
                  </a>
                  <Link href={`/products/${i.productId}`} className="mt-1 block truncate hover:underline">
                    {i.productName}
                  </Link>
                  {i.note && <span className="block truncate text-muted-foreground" title={i.note}>{i.note}</span>}
                </li>
              ))}
            </ul>
            {g.images.length > 60 && <p className="mt-2 text-xs text-muted-foreground">…and {g.images.length - 60} more in the CSV.</p>}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function InstallPrompt() {
  const m = useMutation({ mutationFn: altGalleryApi.installPrompt });
  return (
    <div className="rounded-md border p-2 text-xs">
      <p className="mb-2 text-muted-foreground">The built-in prompt is in use. Copy it into the prompt library to edit and version it; it is used once a version is promoted to production.</p>
      <Button size="sm" variant="outline" disabled={m.isPending || m.isSuccess} onClick={() => m.mutate()}>
        {m.isSuccess ? 'Copied: open AI → Prompt Library' : 'Copy prompt into the prompt library'}
      </Button>
      {m.isError && <p className="mt-1 text-red-700">{getQueryErrorMessage(m.error)}</p>}
    </div>
  );
}

/** Model, effort, tokens, USD spent, budget left and cost per product so far. */
export function AltSpendPanel() {
  const q = useQuery({ queryKey: queryKeys.ai.altGallery.spend, queryFn: altGalleryApi.spend, refetchInterval: 30_000 });
  if (q.isError) return <ErrorState message="Could not load spend." error={q.error} onRetry={() => void q.refetch()} />;
  const s = q.data;
  if (!s) return null;
  const pct = s.capUsd ? Math.min(100, Math.round((s.spentUsd / s.capUsd) * 100)) : 0;
  const rows: Array<[string, string]> = [
    ['Model', `${s.model} (effort ${s.effort})`],
    ['Prompt', `${s.promptVersion} · ${s.promptSource === 'library' ? 'prompt library' : 'built-in'}`],
    ['Spent', usd(s.spentUsd, 2)],
    ['Budget left', s.capUsd === null ? 'No spend cap set' : `${usd(s.remainingUsd, 2)} of ${usd(s.capUsd, 0)}`],
    ['Tokens', `${s.inputTokens.toLocaleString('en-IN')} in · ${s.outputTokens.toLocaleString('en-IN')} out`],
    ['AI calls', String(s.calls)],
    ['Products processed', String(s.products)],
    ['Cost per product', s.costPerProductUsd == null ? '–' : usd(s.costPerProductUsd, 3)],
  ];
  return (
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle className="text-base">{s.provider ? `${PROVIDER_LABEL[s.provider]} spend` : 'AI spend'} on image alt text</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {!s.enabled && (
          <p className="text-sm text-red-700">
            AI alt text is switched off: no provider is available. Set ANTHROPIC_API_KEY or OPENAI_API_KEY on the API and worker services, then choose the provider in{' '}
            <Link href="/ai/settings" className="underline">AI Settings</Link>.
          </p>
        )}
        <div className="h-2 overflow-hidden rounded bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Budget used">
          <div className={pct > 90 ? 'h-full bg-red-600' : 'h-full bg-primary'} style={{ width: `${pct}%` }} />
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="text-xs text-muted-foreground">Generation stops by itself when the next product would go past the budget.</p>
        {s.promptSource === 'builtin' && <InstallPrompt />}
      </CardContent>
    </Card>
  );
}
