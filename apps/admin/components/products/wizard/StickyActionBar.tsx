'use client';

import { Loader2 } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { cn } from '@repo/ui/utils';

export type SaveIndicator = 'saved' | 'saving' | 'unsaved' | 'failed';

export function StickyActionBar({
  indicator,
  lastSavedLabel,
  errorMessage,
  onRetry,
  onPrevious,
  onSave,
  onContinue,
  previousDisabled,
  continueDisabled,
  saveDisabled,
  saveLabel = 'Save Draft',
  continueLabel = 'Continue',
}: {
  indicator: SaveIndicator;
  lastSavedLabel?: string | null;
  /** Latest mutation failed: the human-readable reason. Shown until the next successful save. */
  errorMessage?: string | null;
  onRetry?: () => void;
  onPrevious: () => void;
  onSave: () => void;
  onContinue: () => void;
  previousDisabled?: boolean;
  continueDisabled?: boolean;
  saveDisabled?: boolean;
  saveLabel?: string;
  continueLabel?: string;
}) {
  return (
    <div className="sticky bottom-0 z-20 -mx-1 mt-8 border-t border-border bg-background/95 px-2 py-4 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs">
          <span
            className={cn(
              'inline-flex items-center gap-1.5 font-medium',
              indicator === 'saved' && 'text-emerald-600',
              indicator === 'saving' && 'text-amber-600',
              indicator === 'unsaved' && 'text-red-600',
              indicator === 'failed' && 'text-red-700',
            )}
            data-testid="wizard-save-indicator"
          >
            <span
              className={cn(
                'h-2 w-2 rounded-full',
                indicator === 'saved' && 'bg-emerald-500',
                indicator === 'saving' && 'bg-amber-500',
                indicator === 'unsaved' && 'bg-red-500',
                indicator === 'failed' && 'bg-red-600',
              )}
            />
            {indicator === 'saved' ? 'Saved' : null}
            {indicator === 'failed' ? 'Save failed' : null}
            {indicator === 'saving' ? (
              <>
                <Loader2 className="h-3 w-3 animate-spin" />
                Saving…
              </>
            ) : null}
            {indicator === 'unsaved' ? 'Unsaved' : null}
          </span>
          {errorMessage ? (
            <span className="flex items-center gap-2" data-testid="wizard-save-error">
              <span className="max-w-[48ch] truncate text-red-700 dark:text-red-400" title={errorMessage}>
                {errorMessage}
              </span>
              {onRetry ? (
                <button
                  type="button"
                  onClick={onRetry}
                  className="rounded border border-red-300 px-2 py-0.5 text-[11px] font-medium text-red-700 hover:bg-red-50 dark:text-red-300"
                >
                  Retry
                </button>
              ) : null}
            </span>
          ) : null}
          {!errorMessage && lastSavedLabel ? (
            <span className="text-muted-foreground">Last saved: {lastSavedLabel}</span>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="ghost" size="sm" className="h-9" onClick={onPrevious} disabled={previousDisabled}>
            ← Previous
          </Button>
          <Button type="button" variant="outline" size="sm" className="h-9" onClick={onSave} disabled={saveDisabled}>
            {saveLabel}
          </Button>
          <Button type="button" size="sm" className="h-9 px-4" onClick={onContinue} disabled={continueDisabled}>
            {continueLabel} →
          </Button>
        </div>
      </div>
    </div>
  );
}
