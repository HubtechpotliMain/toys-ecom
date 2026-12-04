'use client';

import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { PageHeader } from '@/components/page-header';
import { AiProviderHint } from '@/components/ai/ai-provider-hint';
import { ProviderBadge } from '@/components/ai/provider-badge';
import { ErrorState } from '@/components/error-state';
import { altTextApi, type AltReviewItem } from '@/lib/api/claude';
import { cn } from '@repo/ui/utils';

const PAGE_SIZE = 40;

const KEYS = {
  review: (flagged: boolean, page: number) => ['ai', 'claude', 'alt-text', 'review', flagged, page] as const,
  plan: ['ai', 'claude', 'alt-text', 'plan'] as const,
  batches: ['ai', 'claude', 'alt-text', 'batches'] as const,
  approved: ['ai', 'claude', 'alt-text', 'approved'] as const,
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

const BATCH_STATUS: Record<string, string> = {
  submitted: 'Running at Anthropic',
  collecting: 'Collecting results',
  collected: 'Finished',
  failed: 'Failed',
  cancelled: 'Cancelled',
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
          {item.productName} · {item.role.replace(/_/g, ' ')} · confidence {item.confidence} <ProviderBadge provider={item.provider} className="ml-1 inline-flex px-1.5 py-0 text-[10px]" />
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
          {!item.clean && item.flags.length === 0 ? (
            <span className="rounded bg-yellow-100 px-1.5 py-0.5 font-medium text-yellow-800">needs a look: confidence {item.confidence}</span>
          ) : null}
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
  const [page, setPage] = useState(0);
  const [bulk, setBulk] = useState<{ running: boolean; approved: number; failed: number; error: string | null }>({ running: false, approved: 0, failed: 0, error: null });
  const refresh = () => void qc.invalidateQueries({ queryKey: KEYS.all });

  const review = useQuery({
    queryKey: KEYS.review(flaggedOnly, page),
    queryFn: () => altTextApi.review({ limit: PAGE_SIZE, offset: page * PAGE_SIZE, flagged: flaggedOnly }),
    placeholderData: keepPreviousData,
  });
  const plan = useQuery({ queryKey: KEYS.plan, queryFn: () => altTextApi.plan({ limit: 1000 }), staleTime: 60_000 });
  const batches = useQuery({ queryKey: KEYS.batches, queryFn: () => altTextApi.batches(), refetchInterval: 60_000 });
  const approved = useQuery({ queryKey: KEYS.approved, queryFn: () => altTextApi.approved() });

  const sample = useMutation({ mutationFn: () => altTextApi.sample({ limit: 8, writeDrafts: true }), onSuccess: refresh });
  const submit = useMutation({ mutationFn: () => altTextApi.submitBatch({ limit: 1000 }), onSuccess: refresh });
  const collect = useMutation({ mutationFn: () => altTextApi.collect(), onSuccess: refresh });
  const undo = useMutation({ mutationFn: (draftId: string) => altTextApi.rollback(draftId), onSuccess: refresh });

  // The server approves 200 at a time; keep going until none are left.
  const approveEveryClean = async () => {
    setBulk({ running: true, approved: 0, failed: 0, error: null });
    let approvedTotal = 0;
    let failedTotal = 0;
    try {
      for (let round = 0; round < 40; round++) {
        const res = await altTextApi.approveAllClean();
        approvedTotal += res.approved;
        failedTotal += res.failed.length;
        setBulk({ running: true, approved: approvedTotal, failed: failedTotal, error: null });
        if (res.approved === 0 || res.remainingClean === 0) break;
      }
      setBulk({ running: false, approved: approvedTotal, failed: failedTotal, error: null });
    } catch (err) {
      setBulk({ running: false, approved: approvedTotal, failed: failedTotal, error: errorText(err) });
    }
    setPage(0);
    refresh();
  };

  if (review.isError) return <ErrorState error={review.error} onRetry={() => review.refetch()} />;

  const items = review.data?.items ?? [];
  const backlog = review.data?.backlog;
  const counts = review.data?.counts;
  const p = plan.data;
  const running = (batches.data ?? []).filter((b) => b.status === 'submitted' || b.status === 'collecting').length;
  const listTotal = counts ? (flaggedOnly ? counts.flagged : counts.waiting) : 0;
  const pages = Math.max(1, Math.ceil(listTotal / PAGE_SIZE));
  const total = backlog && counts ? backlog.images + counts.waiting + counts.approved : 0;

  return (
    <>
      <PageHeader
        title="AI alt text"
        actions={<AiProviderHint task="alt_text" />}
        description="The AI looks at each product photo and drafts alt text. Nothing is saved to an image until you approve it, and alt text someone already wrote is never replaced."
      />
      <p className="-mt-3 mb-4 rounded-md border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">
        The newer screen does whole galleries at once (every photo of a product together), also fixes weak alt text, and reviews by product:{' '}
        <a href="/bulk-ai-seo/alt-text" className="font-medium underline">
          Bulk AI SEO → Image alt text
        </a>
        . This page stays for the older empty-alt-only queue and its Batch API runs.
      </p>

      <div className="grid gap-4">
        <Card>
          <CardHeader><CardTitle className="text-base">Progress</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            {backlog && counts ? (
              <>
                <div className="grid gap-2 sm:grid-cols-4">
                  {[
                    { label: 'Not started', value: backlog.images, hint: `on ${backlog.products} products` },
                    { label: 'Waiting for review', value: counts.waiting, hint: `${counts.clean} passed every check, ${counts.flagged} need a look` },
                    { label: 'Approved', value: counts.approved, hint: 'live on the storefront' },
                    { label: 'Rejected', value: counts.rejected, hint: 'left without alt text' },
                  ].map((s) => (
                    <div key={s.label} className="rounded-md border px-3 py-2">
                      <p className="text-xs text-muted-foreground">{s.label}</p>
                      <p className="text-xl font-semibold tabular-nums">{s.value}</p>
                      <p className="text-xs text-muted-foreground">{s.hint}</p>
                    </div>
                  ))}
                </div>
                {total > 0 ? (
                  <div
                    className="h-2 overflow-hidden rounded bg-muted"
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={total}
                    aria-valuenow={counts.approved}
                    aria-label="Photos with approved alt text"
                  >
                    <div className="h-full bg-green-600" style={{ width: `${Math.round((counts.approved / total) * 100)}%` }} />
                  </div>
                ) : null}
              </>
            ) : (
              <div className="h-16 animate-pulse rounded bg-muted" />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Step 1: generate drafts</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            {p ? (
              <p className="text-muted-foreground">
                {p.images === 0
                  ? 'Every photo either has alt text or has a draft waiting.'
                  : `The next batch covers ${p.products} products (${p.images} photos), estimated at $${p.estimatedUsd} on ${p.model}.`}{' '}
                {p.budget.capUsd === null || p.budget.remainingUsd === null
                  ? 'No spend cap set.'
                  : `Budget: ${p.budget.remainingUsd} left of ${p.budget.capUsd}.`}
                {p.fitsBudget ? '' : ' This does not fit the remaining budget.'}
              </p>
            ) : plan.isError ? (
              <p className="text-red-700">
                Cost estimate unavailable: {errorText(plan.error)}. If it says the provider is unavailable, check its API key on the server and the choice in AI Settings.
              </p>
            ) : null}
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="outline" disabled={sample.isPending || !backlog?.images} onClick={() => sample.mutate()}>
                {sample.isPending ? 'Running sample…' : 'Try 8 products first'}
              </Button>
              <Button size="sm" disabled={submit.isPending || !p?.images || !p.fitsBudget} onClick={() => submit.mutate()}>
                {submit.isPending ? 'Submitting…' : p?.images ? `Generate for all ${p.images} photos` : 'Generate for all photos'}
              </Button>
              <Button size="sm" variant="outline" disabled={collect.isPending || running === 0} onClick={() => collect.mutate()}>
                {collect.isPending ? 'Checking…' : `Check ${running} running batch${running === 1 ? '' : 'es'}`}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Try 8 products first and read the results in step 2. A full batch covers up to 1,000 products; it usually finishes within an hour and its drafts
              appear here automatically. If photos remain afterwards, press Generate again.
            </p>
            {sample.data ? (
              <p className="text-xs">
                Sample: {sample.data.images} photos on {sample.data.products} products, {sample.data.flagged} flagged, cost ${sample.data.costUsd}
                {sample.data.images ? ` ($${sample.data.perImageUsd} per photo)` : ''}.
              </p>
            ) : null}
            {submit.data ? <p className="text-xs">Batch submitted: {submit.data.images} photos, ${submit.data.reservedUsd} reserved.</p> : null}
            {[sample, submit, collect].map((m, i) => (m.isError ? <p key={i} className="text-xs text-red-700">{errorText(m.error)}</p> : null))}

            {(batches.data ?? []).length > 0 ? (
              <ul className="divide-y rounded-md border text-xs">
                {(batches.data ?? []).slice(0, 5).map((b) => (
                  <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5">
                    <span>{new Date(b.created_at).toLocaleString()} · {b.total_items} photos</span>
                    <span className="text-muted-foreground">
                      {BATCH_STATUS[b.status] ?? b.status}
                      {b.result?.draftsWritten != null ? ` · ${b.result.draftsWritten} drafts` : ''}
                      {b.result?.costUsd != null ? ` · $${b.result.costUsd}` : ''}
                      {b.failed_items ? ` · ${b.failed_items} failed` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center justify-between gap-3 text-base">
              <span>Step 2: review and approve</span>
              <span className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setFlaggedOnly(!flaggedOnly);
                    setPage(0);
                  }}
                  aria-pressed={flaggedOnly}
                >
                  {flaggedOnly ? 'Show all' : `Show the ${counts?.flagged ?? 0} that need a look`}
                </Button>
                <Button size="sm" disabled={bulk.running || !counts?.clean} onClick={() => void approveEveryClean()}>
                  {bulk.running ? `Approving… ${bulk.approved} done` : `Approve all ${counts?.clean ?? 0} that passed every check`}
                </Button>
              </span>
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              &ldquo;Passed every check&rdquo; means: the right length, different from the product&apos;s other photos, no claim a photo cannot show, the photo matches the
              product, and the model was confident. The rest are never approved in bulk; a person decides each one.
            </p>
          </CardHeader>
          <CardContent className={cn(review.isFetching && 'opacity-60')}>
            {!bulk.running && (bulk.approved > 0 || bulk.failed > 0 || bulk.error) ? (
              <p className="mb-2 text-xs">
                {bulk.approved} approved{bulk.failed ? `, ${bulk.failed} could not be approved and are still waiting` : ''}.
                {bulk.error ? <span className="text-red-700"> Stopped early: {bulk.error}</span> : null}
              </p>
            ) : null}
            {review.isLoading ? (
              <div className="h-32 animate-pulse rounded bg-muted" />
            ) : items.length === 0 ? (
              <p className="text-sm text-muted-foreground">{flaggedOnly ? 'Nothing needs a look.' : 'No drafts are waiting. Generate some in step 1.'}</p>
            ) : (
              <ul className="divide-y">
                {items.map((item) => (
                  <DraftRow key={item.draftId} item={item} onDone={refresh} />
                ))}
              </ul>
            )}
            {pages > 1 ? (
              <div className="mt-3 flex items-center justify-between text-xs">
                <Button size="sm" variant="outline" disabled={page <= 0} onClick={() => setPage(page - 1)}>Previous</Button>
                <span className="tabular-nums">Page {Math.min(page + 1, pages)} of {pages}</span>
                <Button size="sm" variant="outline" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Next</Button>
              </div>
            ) : null}
          </CardContent>
        </Card>

        {(approved.data ?? []).length > 0 ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Recently approved</CardTitle>
              <p className="text-xs text-muted-foreground">Spot-check these. Undo removes the alt text again; it refuses if someone has edited it since.</p>
            </CardHeader>
            <CardContent>
              <ul className="divide-y">
                {(approved.data ?? []).map((a) => (
                  <li key={a.draftId} className="flex items-center gap-3 py-2">
                    {/* eslint-disable-next-line @next/next/no-img-element -- remote catalogue photo shown for review only */}
                    <img src={a.imageUrl} alt="" loading="lazy" className="h-12 w-12 shrink-0 rounded border bg-muted object-contain" />
                    <p className="min-w-0 flex-1 text-sm">{a.alt}</p>
                    <Button size="sm" variant="outline" disabled={undo.isPending} onClick={() => undo.mutate(a.draftId)}>Undo</Button>
                  </li>
                ))}
              </ul>
              {undo.isError ? <p className="mt-2 text-xs text-red-700">{errorText(undo.error)}</p> : null}
            </CardContent>
          </Card>
        ) : null}
      </div>
    </>
  );
}
