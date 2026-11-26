'use client';

import { Loader2 } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@repo/ui/button';
import { altGalleryApi, type AltRun } from '@/lib/api/alt-gallery';
import { getQueryErrorMessage } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';

const ACTIVE = new Set(['pending', 'processing']);

export const RUN_STATUS_LABEL: Record<string, string> = {
  pending: 'Queued',
  processing: 'Running',
  completed: 'Finished',
  failed: 'Stopped (error)',
  cancelled: 'Cancelled',
  budget_reached: 'Stopped: budget reached',
  dead_letter: 'Failed',
};

export const usd = (n: number | null | undefined, dp = 2) => (n == null ? '–' : `$${n.toFixed(dp)}`);

/** Live progress of the latest run (products done / failed, images drafted, tokens, cost) with Cancel. */
export function AltProgressStrip({ onOpenReview }: { onOpenReview?: () => void }) {
  const qc = useQueryClient();
  const runs = useQuery({
    queryKey: queryKeys.ai.altGallery.runs,
    queryFn: altGalleryApi.runs,
    refetchInterval: (q) => (q.state.data?.some((r) => ACTIVE.has(r.status)) ? 4000 : 30_000),
  });
  const cancel = useMutation({
    mutationFn: (runId: string) => altGalleryApi.cancelRun(runId),
    onSettled: () => void qc.invalidateQueries({ queryKey: queryKeys.ai.altGallery.all }),
  });
  const run: AltRun | undefined = runs.data?.[0];
  if (!run) return null;
  const active = ACTIVE.has(run.status);
  const total = Math.max(run.productsTotal, 1);
  const pct = Math.min(100, Math.round(((run.productsDone + run.productsFailed) / total) * 100));

  return (
    <section aria-label="Latest alt-text run" aria-live="polite" className="mb-4 rounded-lg border bg-card p-3 text-sm">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="flex items-center gap-1.5 font-medium">
          {active && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          {RUN_STATUS_LABEL[run.status] ?? run.status}
        </span>
        <span>
          {run.productsDone + run.productsFailed}/{run.productsTotal} products
          {run.productsFailed ? <span className="text-red-700"> · {run.productsFailed} failed</span> : null}
        </span>
        <span>{run.imagesDrafted} images drafted</span>
        {run.needsManual ? <span className="text-amber-700">{run.needsManual} need a person</span> : null}
        <span className="tabular-nums text-muted-foreground">
          {(run.inputTokens + run.outputTokens).toLocaleString('en-IN')} tokens · {usd(run.costUsd, 3)}
        </span>
        <span className="text-muted-foreground">
          job {Math.min(run.chunksDone + (active ? 1 : 0), run.chunkCount)}/{run.chunkCount}
        </span>
        <span className="ml-auto flex gap-2">
          {active && (
            <Button size="sm" variant="outline" disabled={cancel.isPending} onClick={() => cancel.mutate(run.runId)}>
              Cancel run
            </Button>
          )}
          {!active && run.imagesDrafted > 0 && onOpenReview && (
            <Button size="sm" onClick={onOpenReview}>
              Review drafts
            </Button>
          )}
        </span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Run progress">
        <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
      </div>
      {run.error && <p className="mt-2 text-xs text-red-700">{run.error}</p>}
      {cancel.isError && <p className="mt-2 text-xs text-red-700">{getQueryErrorMessage(cancel.error)}</p>}
    </section>
  );
}
