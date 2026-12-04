'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { AiProviderHint } from '@/components/ai/ai-provider-hint';
import { ProviderBadge } from '@/components/ai/provider-badge';
import { PROVIDER_LABEL } from '@/lib/api/ai-provider';
import { ErrorState } from '@/components/error-state';
import { ClaudeDraftField } from '@/components/ai/claude-draft-field';
import { claudeApi, type ClaudeBatchPlan } from '@/lib/api/claude';
import { formatDateTime } from '@/lib/utils';

const KEYS = {
  budget: ['ai', 'claude', 'budget'] as const,
  batches: ['ai', 'claude', 'batches'] as const,
  review: (offset: number) => ['ai', 'claude', 'review', offset] as const,
};

function errText(e: unknown) {
  return e instanceof Error ? e.message : 'Request failed';
}

/**
 * Claude content drafts: spend, the catalogue batch, and the review queue.
 * Nothing on this page changes a product except an Approve click on one field.
 */
export default function ClaudeDraftsPage() {
  const qc = useQueryClient();
  const [offset, setOffset] = useState(0);
  const [plan, setPlan] = useState<ClaudeBatchPlan | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const budgetQ = useQuery({ queryKey: KEYS.budget, queryFn: async () => (await claudeApi.budget()).data });
  const batchesQ = useQuery({ queryKey: KEYS.batches, queryFn: async () => (await claudeApi.batches()).data ?? [] });
  const reviewQ = useQuery({
    queryKey: KEYS.review(offset),
    queryFn: async () => (await claudeApi.review({ limit: 10, offset })).data?.items ?? [],
  });

  const refreshAll = () => {
    void qc.invalidateQueries({ queryKey: ['ai', 'claude'] });
  };

  const planM = useMutation({
    mutationFn: async () => (await claudeApi.planAll()).data,
    onSuccess: (p) => {
      setPlan(p ?? null);
      setError(null);
    },
    onError: (e) => setError(errText(e)),
  });
  const submitM = useMutation({
    mutationFn: async () => claudeApi.submitAll(),
    onSuccess: (res) => {
      const viaOpenAi = (res?.data as { provider?: string } | undefined)?.provider === 'openai';
      setNotice(
        viaOpenAi
          ? 'Started on OpenAI. Products are written 10 at a time; drafts appear in the review queue as they finish.'
          : 'Batch submitted. Most batches finish within an hour; press "Check" to collect the drafts.',
      );
      setPlan(null);
      refreshAll();
    },
    onError: (e) => setError(errText(e)),
  });
  const checkM = useMutation({
    mutationFn: async (jobId: string) => (await claudeApi.refreshBatch(jobId)).data as { status?: string },
    onSuccess: (r) => {
      setNotice(r?.status === 'collected' ? 'Results collected into the review queue.' : 'Still processing; check again later.');
      refreshAll();
    },
    onError: (e) => setError(errText(e)),
  });
  const decideM = useMutation({
    mutationFn: async (v: { draftId: string; approve: boolean; content?: string }) =>
      v.approve ? claudeApi.approve(v.draftId, v.content) : claudeApi.reject(v.draftId),
    onSuccess: () => {
      setError(null);
      void qc.invalidateQueries({ queryKey: ['ai', 'claude', 'review'] });
    },
    onError: (e) => setError(errText(e)),
  });

  const budget = budgetQ.data;
  const openBatch = (batchesQ.data ?? []).some((b) => b.status === 'submitted');

  return (
    <>
      <PageHeader
        title="AI content drafts"
        description="AI-written titles, descriptions, features and FAQs wait here until someone approves them, one field at a time."
        actions={
          <div className="flex items-center gap-3">
            <AiProviderHint task="content_pack" />
            <Link href="/ai" className="text-sm text-primary hover:underline">
              ← AI Platform
            </Link>
          </div>
        }
      />

      {error ? <p className="mb-4 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p> : null}
      {notice ? <p className="mb-4 rounded border border-green-200 bg-green-50 p-3 text-sm text-green-800">{notice}</p> : null}

      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Spend</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            {budgetQ.isError ? (
              <ErrorState error={budgetQ.error} onRetry={() => void budgetQ.refetch()} />
            ) : budget ? (
              <>
                {!budget.enabled ? (
                  <p className="text-amber-800">
                    {budget.provider ? PROVIDER_LABEL[budget.provider] : 'The selected provider'} is not available on the API. Check its key in{' '}
                    <Link href="/ai/settings" className="underline">AI Settings</Link>.
                  </p>
                ) : null}
                <p>
                  {budget.provider ? `${PROVIDER_LABEL[budget.provider]}: ` : ''}Spent <strong>${budget.spentUsd.toFixed(2)}</strong>, reserved ${budget.reservedUsd.toFixed(2)}
                  {budget.capUsd === null || budget.remainingUsd === null ? (
                    ', no spend cap set.'
                  ) : (
                    <>
                      , cap ${budget.capUsd.toFixed(2)}. <strong>${budget.remainingUsd.toFixed(2)} left.</strong>
                    </>
                  )}
                </p>
                <p className="text-muted-foreground">Writer model: {budget.models.content}</p>
              </>
            ) : (
              <p className="text-muted-foreground">Loading…</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Whole catalogue</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="text-muted-foreground">
              {budget?.provider === 'openai'
                ? 'Writes drafts for every active product on OpenAI, 10 products at a time (standard price). Products are not changed.'
                : 'Writes drafts for every active product using the Batch API (half price). Products are not changed.'}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" disabled={planM.isPending || !budget?.enabled} onClick={() => planM.mutate()}>
                {planM.isPending ? 'Estimating…' : 'Estimate cost'}
              </Button>
              {plan ? (
                <Button
                  size="sm"
                  disabled={submitM.isPending || !plan.fitsBudget || openBatch}
                  onClick={() => {
                    if (window.confirm(`Submit ${plan.products} products to ${plan.model} for about $${plan.estimatedUsd.toFixed(2)}?`)) {
                      submitM.mutate();
                    }
                  }}
                >
                  {submitM.isPending ? 'Submitting…' : `Submit ${plan.products} products`}
                </Button>
              ) : null}
            </div>
            {plan ? (
              <p>
                {plan.products} products × ${plan.perProductUsd.toFixed(3)} ≈ <strong>${plan.estimatedUsd.toFixed(2)}</strong> on {plan.model}.{' '}
                {plan.fitsBudget ? 'Fits the remaining budget.' : 'Does not fit the remaining budget.'}
                {openBatch ? ' A batch is already running.' : ''}
              </p>
            ) : null}
            <BatchList
              jobs={batchesQ.data ?? []}
              checking={checkM.isPending}
              onCheck={(id) => checkM.mutate(id)}
            />
          </CardContent>
        </Card>
      </div>

      <h2 className="mb-3 text-lg font-semibold">Review queue</h2>
      {reviewQ.isError ? (
        <ErrorState error={reviewQ.error} onRetry={() => void reviewQ.refetch()} />
      ) : !(reviewQ.data ?? []).length ? (
        <p className="text-sm text-muted-foreground">{reviewQ.isLoading ? 'Loading…' : 'No drafts waiting for review.'}</p>
      ) : (
        <div className="space-y-4">
          {reviewQ.data!.map((item) => (
            <Card key={item.productId}>
              <CardHeader>
                <CardTitle className="flex flex-wrap items-center gap-3 text-base">
                  <Link href={`/products/${item.productId}`} className="hover:underline">
                    {item.name}
                  </Link>
                  <span className="text-xs font-normal text-muted-foreground">
                    {item.category ?? 'No category'} · {item.status}
                  </span>
                  {item.flagCount ? (
                    <span className="rounded bg-red-100 px-2 py-0.5 text-xs font-medium text-red-800">
                      {item.flagCount} fact-check flag{item.flagCount === 1 ? '' : 's'}
                    </span>
                  ) : null}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {item.fields.map((f) => (
                  <ClaudeDraftField
                    key={f.draftId}
                    field={f}
                    busy={decideM.isPending}
                    onApprove={(content) => decideM.mutate({ draftId: f.draftId, approve: true, content })}
                    onReject={() => decideM.mutate({ draftId: f.draftId, approve: false })}
                  />
                ))}
              </CardContent>
            </Card>
          ))}
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={offset === 0} onClick={() => setOffset((o) => Math.max(0, o - 10))}>
              Previous
            </Button>
            <Button size="sm" variant="outline" disabled={(reviewQ.data ?? []).length < 10} onClick={() => setOffset((o) => o + 10)}>
              Next
            </Button>
          </div>
        </div>
      )}
    </>
  );
}

function BatchList({
  jobs,
  checking,
  onCheck,
}: {
  jobs: Array<{ id: string; status: string; totalItems: number; createdAt: string; result: { draftsWritten?: number; costUsd?: number } | null; metadata: { model?: string; provider?: string } }>;
  checking: boolean;
  onCheck: (id: string) => void;
}) {
  if (!jobs.length) return null;
  return (
    <ul className="divide-y rounded border">
      {jobs.slice(0, 5).map((j) => (
        <li key={j.id} className="flex flex-wrap items-center justify-between gap-2 p-2">
          <span>
            <ProviderBadge provider={j.metadata?.provider ?? 'claude'} className="mr-1 inline-flex" />
            {formatDateTime(j.createdAt)} · {j.totalItems} products · {j.metadata?.model ?? ''} ·{' '}
            <strong>{j.status}</strong>
            {j.result?.draftsWritten != null ? ` · ${j.result.draftsWritten} drafts · $${(j.result.costUsd ?? 0).toFixed(2)}` : ''}
          </span>
          {j.status === 'submitted' ? (
            <Button size="sm" variant="outline" disabled={checking} onClick={() => onCheck(j.id)}>
              Check
            </Button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
