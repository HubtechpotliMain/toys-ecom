'use client';

import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@repo/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@repo/ui/dialog';
import { altGalleryApi, type AltMode, type AltPlan, type AltScope, type AltSkipReason } from '@/lib/api/alt-gallery';
import { getQueryErrorMessage } from '@/lib/api-client';
import { usd } from './alt-progress-strip';
import { AiProviderHint } from '@/components/ai/ai-provider-hint';
import { PROVIDER_LABEL } from '@/lib/api/ai-provider';

const SKIP_LABEL: Record<AltSkipReason, string> = {
  job_running: 'a job is already running for it',
  draft_waiting: 'drafts are waiting for review',
  no_images: 'no images',
  alt_good: 'alt text is already good',
  not_found: 'product not found',
};

/**
 * Dry run first (no AI call): eligible and skipped counts and the estimated
 * cost. Only "Start" queues the jobs.
 */
export function AltPlanDialog({ scope, onClose, onStarted }: { scope: AltScope | null; onClose: () => void; onStarted: () => void }) {
  const [mode, setMode] = useState<AltMode>('only_missing_or_weak');
  const plan = useMutation({ mutationFn: (s: AltScope) => altGalleryApi.plan(s) });
  const start = useMutation({ mutationFn: (s: AltScope) => altGalleryApi.start(s), onSuccess: onStarted });

  useEffect(() => {
    if (scope) plan.mutate({ ...scope, mode });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-plan when the scope or mode changes
  }, [scope, mode]);

  const p: AltPlan | undefined = plan.data;
  return (
    <Dialog open={scope !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Generate alt text drafts</DialogTitle>
          <DialogDescription>The AI looks at every photo of each product and writes one draft per photo. Nothing goes live until you approve it.</DialogDescription>
          <AiProviderHint task="alt_text" />
        </DialogHeader>

        <fieldset className="space-y-1 text-sm">
          <legend className="mb-1 font-medium">Which photos</legend>
          <label className="flex items-center gap-2">
            <input type="radio" name="alt-mode" checked={mode === 'only_missing_or_weak'} onChange={() => setMode('only_missing_or_weak')} />
            Only missing or weak alt text (recommended)
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="alt-mode" checked={mode === 'all'} onChange={() => setMode('all')} />
            All photos (rewrite good ones too)
          </label>
        </fieldset>

        {plan.isPending && <p className="text-sm text-muted-foreground">Checking the products…</p>}
        {plan.isError && <p className="text-sm text-red-700">{getQueryErrorMessage(plan.error)}</p>}
        {p && (
          <div className="space-y-2 text-sm" data-testid="alt-plan-summary">
            <p>
              <strong>{p.totals.products}</strong> products, <strong>{p.totals.images}</strong> photos, in {p.totals.jobs} job(s) of up to 25.
            </p>
            <p>
              Estimated cost <strong>{usd(p.totals.estimatedUsd)}</strong> · {p.budget.capUsd === null ? 'no spend cap set' : <>budget left {usd(p.budget.remainingUsd)} of {usd(p.budget.capUsd, 0)}</>}
            </p>
            <p className="text-xs text-muted-foreground">
              {p.model} · effort {p.effort} · prompt {p.promptVersion} ({p.promptSource === 'library' ? 'prompt library' : 'built-in'})
            </p>
            {p.skipped.length > 0 && (
              <div>
                <p className="font-medium">Skipped {p.skipped.length}:</p>
                <ul className="list-disc pl-5 text-muted-foreground">
                  {Object.entries(p.skipCounts).map(([reason, n]) => (
                    <li key={reason}>
                      {n} — {SKIP_LABEL[reason as AltSkipReason] ?? reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {!p.enabled && (
              <p className="text-red-700">
                {p.provider ? PROVIDER_LABEL[p.provider] : 'The selected AI provider'} is not available for alt text. Check AI Settings and the API key on Railway.
              </p>
            )}
            {!p.fitsBudget && <p className="text-red-700">This run would go over the alt-text budget. Choose fewer products.</p>}
          </div>
        )}
        {start.isError && <p className="text-sm text-red-700">{getQueryErrorMessage(start.error)}</p>}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!p || !p.totals.products || !p.fitsBudget || !p.enabled || start.isPending}
            onClick={() => scope && start.mutate({ ...scope, mode })}
          >
            {start.isPending ? 'Starting…' : `Start (${p?.totals.products ?? 0} products)`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
