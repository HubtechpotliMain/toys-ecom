'use client';

import { Button } from '@repo/ui/button';
import type { AiJobStage } from './WizardSaveManager';

export function AiJobStatusStrip({
  busy,
  stageLabel,
  stage,
  jobError,
  jobId,
  onCancel,
  onRetry,
}: {
  busy?: boolean;
  stageLabel?: string;
  stage?: AiJobStage;
  jobError?: string | null;
  jobId?: string | null;
  onCancel?: () => void | Promise<void>;
  onRetry?: () => void | Promise<void>;
}) {
  const showFailure = Boolean(jobError) || stage === 'failed' || stage === 'stuck';
  const showProgress = Boolean(busy) && !showFailure;

  if (!showProgress && !showFailure) return null;

  if (showFailure) {
    return (
      <div className="flex flex-wrap items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
        <span className="font-medium">{stage === 'stuck' ? 'Job stuck — Retry' : jobError || 'AI generation failed'}</span>
        {onRetry ? (
          <Button type="button" variant="outline" size="sm" className="h-7" onClick={() => void onRetry()}>
            Retry
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
      <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-amber-500" aria-hidden />
      <span className="font-medium">{stageLabel || 'Generating…'}</span>
      {jobId && jobId !== 'sync' ? <span className="font-mono opacity-60">({jobId.slice(0, 8)}…)</span> : null}
      {onCancel ? (
        <Button type="button" variant="outline" size="sm" className="ml-auto h-7" onClick={() => void onCancel()}>
          Cancel
        </Button>
      ) : null}
    </div>
  );
}
