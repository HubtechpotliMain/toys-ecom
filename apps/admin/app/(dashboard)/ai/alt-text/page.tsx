'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { altTextApi, type AltReviewItem } from '@/lib/api/claude';
import { cn } from '@repo/ui/utils';

const KEYS = {
  review: (flagged: boolean) => ['ai', 'claude', 'alt-text', 'review', flagged] as const,
  plan: ['ai', 'claude', 'alt-text', 'plan'] as const,
  batches: ['ai', 'claude', 'alt-text', 'batches'] as const,
  all: ['ai', 'claude', 'alt-text'] as const,
};

const FLAG_LABEL: Record<string, string> = {
  too_short: 'too short',
  too_long: 'over 125 characters',
  same_as_name: 'only repeats the product name',
  duplicate_in_product: 'same text as another photo',
  banned_opening: 'starts with "image of"',
  unsupported_claim: 'states something a photo cannot show',
  does_not_match_product: 'photo may not show this product',
  low_confidence: 'model was unsure',
  image_issue: 'problem with the photo',
};

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : 'Request failed';
}

function DraftRow({ item, onDone }: { item: AltReviewItem; onDone: () => void }) {
  const [text, setText] = useState(item.alt);
  const approve = useMutation({ mutationFn: () => altTextApi.approve(item.draftId, text === item.alt ? undefined : text), onSuccess: onDone });
  const reject = useMutation({ mutationFn: () => altTextApi.reject(item.draftId), onSuccess: onDone });
  const busy = approve.isPending || reject.isPending;

  return (
    <li className="flex flex-wrap gap-3 py-3">
      {/* eslint-disable-next-line @next/next/no-img-element -- remote catalogue photo shown for review only */}
      <img src={item.imageUrl} alt="" loading="lazy" className="h-24 w-24 shrink-0 rounded border bg-muted object-contain" />
      <div className="min-w-0 flex-1 space-y-1.5">
        <p className="truncate text-xs text-muted-foreground">
          {item.productName} · {item.role.replace(/_/g, ' ')} · confidence {item.confidence}
        </p>
        <Input value={text} onChange={(e) => setText(e.target.value)} maxLength={255} aria-label={`Alt text for a photo of ${item.productName}`} className="text-sm" />
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="tabular-nums text-muted-foreground">{text.length} characters</span>
          {item.clean ? (
            <span className="rounded bg-green-100 px-1.5 py-0.5 font-medium text-green-800">passed every check</span>
          ) : (
            item.flags.map((f) => (
              <span key={f} className="rounded bg-yellow-100 px-1.5 py-0.5 font-medium text-yellow-800">{FLAG_LABEL[f] ?? f}</span>
            ))
          )}
          {item.issue ? <span className="text-orange-700">Photo: {item.issue}</span> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" disabled={busy || text.trim().length < 5} onClick={() => approve.mutate()}>Approve</Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => reject.mutate()}>Reject</Button>
          {approve.isError || reject.isError ? <span className="text-xs text-red-700">{errorText(approve.error ?? reject.error)}</span> : null}
        </div>
      </div>
    </li>
  );
}

export default function AltTextPage() {
  const qc = useQueryClient();
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const refresh = () => void qc.invalidateQueries({ queryKey: KEYS.all });

  const review = useQuery({ queryKey: KEYS.review(flaggedOnly), queryFn: () => altTextApi.review({ limit: 40, flagged: flaggedOnly }) });
  const plan = useQuery({ queryKey: KEYS.plan, queryFn: () => altTextApi.plan({ limit: 1000 }), staleTime: 60_000 });
  const batches = useQuery({ queryKey: KEYS.batches, queryFn: () => altTextApi.batches() });

  const sample = useMutation({ mutationFn: () => altTextApi.sample({ limit: 8, writeDrafts: true }), onSuccess: refresh });
  const submit = useMutation({ mutationFn: () => altTextApi.submitBatch({ limit: 1000 }), onSuccess: refresh });
  const collect = useMutation({ mutationFn: () => altTextApi.collect(), onSuccess: refresh });
  const approveClean = useMutation({
    mutationFn: () => altTextApi.approveClean((review.data?.items ?? []).filter((i) => i.clean).map((i) => i.draftId)),
    onSuccess: refresh,
  });

  if (review.isError) return <ErrorState error={review.error} onRetry={() => review.refetch()} />;

  const items = review.data?.items ?? [];
  const backlog = review.data?.backlog;
  const cleanCount = items.filter((i) => i.clean).length;
  const p = plan.data;
  const waiting = (batches.data ?? []).filter((b) => b.status === 'submitted' || b.status === 'collecting').length;

  return (
    <>
      <PageHeader
        title="Image alt text"
        description="Claude looks at each product photo and drafts alt text. Nothing is saved to an image until you approve it, and alt text someone already wrote is never replaced."
      />

      <div className="grid gap-4">
        <Card>
          <CardHeader><CardTitle className="text-base">Backlog and cost</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p>
              {backlog ? (
                <>
                  <strong className="tabular-nums">{backlog.images}</strong> photos on <strong className="tabular-nums">{backlog.products}</strong>{' '}
                  published products have no alt text and no draft. <strong className="tabular-nums">{backlog.draftsWaiting}</strong> drafts are waiting for review.
                </>
              ) : (
                'Loading…'
              )}
            </p>
            {p ? (
              <p className="text-muted-foreground">
                A batch over {p.products} products ({p.images} photos) is estimated at ${p.estimatedUsd} on {p.model}. Claude budget: $
                {p.budget.remainingUsd} left of ${p.budget.capUsd}. {p.fitsBudget ? '' : 'This does not fit the remaining budget.'}
              </p>
            ) : plan.isError ? (
              <p className="text-red-700">Cost estimate unavailable: {errorText(plan.error)}</p>
            ) : null}
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="outline" disabled={sample.isPending || !backlog?.images} onClick={() => sample.mutate()}>
                {sample.isPending ? 'Running sample…' : 'Run a sample of 8 products'}
              </Button>
              <Button size="sm" disabled={submit.isPending || !p?.images || !p.fitsBudget} onClick={() => submit.mutate()}>
                {submit.isPending ? 'Submitting…' : 'Submit the full batch'}
              </Button>
              <Button size="sm" variant="outline" disabled={collect.isPending || waiting === 0} onClick={() => collect.mutate()}>
                {collect.isPending ? 'Checking…' : `Check ${waiting} running batch${waiting === 1 ? '' : 'es'}`}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Run the sample first and read the results below before submitting the full batch. A batch usually finishes within an hour and is
              collected automatically every 15 minutes.
            </p>
            {sample.data ? (
              <p className="text-xs">
                Sample: {sample.data.images} photos on {sample.data.products} products, {sample.data.flagged} flagged, cost ${sample.data.costUsd}
                {sample.data.images ? ` ($${sample.data.perImageUsd} per photo)` : ''}.
              </p>
            ) : null}
            {submit.data ? (
              <p className="text-xs">Batch submitted: {submit.data.images} photos, ${submit.data.reservedUsd} reserved.</p>
            ) : null}
            {[sample, submit, collect].map((m, i) => (m.isError ? <p key={i} className="text-xs text-red-700">{errorText(m.error)}</p> : null))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center justify-between gap-3 text-base">
              <span>Drafts to review</span>
              <span className="flex flex-wrap items-center gap-2">
                <Button size="sm" variant="outline" onClick={() => setFlaggedOnly(!flaggedOnly)} aria-pressed={flaggedOnly}>
                  {flaggedOnly ? 'Show all' : 'Show flagged only'}
                </Button>
                <Button size="sm" disabled={approveClean.isPending || cleanCount === 0} onClick={() => approveClean.mutate()}>
                  {approveClean.isPending ? 'Approving…' : `Approve the ${cleanCount} that passed every check`}
                </Button>
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className={cn(review.isFetching && 'opacity-60')}>
            {approveClean.data ? (
              <p className="mb-2 text-xs">
                {approveClean.data.approved} approved, {approveClean.data.skipped.length} left for a person to check.
              </p>
            ) : null}
            {review.isLoading ? (
              <div className="h-32 animate-pulse rounded bg-muted" />
            ) : items.length === 0 ? (
              <p className="text-sm text-muted-foreground">No drafts are waiting.</p>
            ) : (
              <ul className="divide-y">
                {items.map((item) => (
                  <DraftRow key={item.draftId} item={item} onDone={refresh} />
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
