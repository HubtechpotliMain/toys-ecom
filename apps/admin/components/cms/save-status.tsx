'use client';

import { useEffect, useState } from 'react';
import { AlertCircle, Check, CircleDashed, Loader2 } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { cn } from '@/lib/utils';
import type { SaveState } from './use-content-editor';

function relativeTime(ts: number): string {
  const secs = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (secs < 5) return 'just now';
  if (secs < 60) return `${secs}s ago`;
  const mins = Math.round(secs / 60);
  if (mins < 60) return `${mins} min ago`;
  return `${Math.round(mins / 60)} h ago`;
}

/**
 * Always-visible answer to "did that save?".
 *
 * Toasts disappear; this does not. The editor previously gave no persistent
 * signal at all, so an operator had no way to tell a saved draft from a failed
 * one except by reloading.
 */
export function SaveStatus({
  state,
  onRetry,
  className,
}: {
  state: SaveState;
  onRetry?: () => void;
  className?: string;
}) {
  // Re-render so "just now" ages into "2 min ago" without a user interaction.
  const [, tick] = useState(0);
  useEffect(() => {
    if (state.status !== 'saved' && state.status !== 'published') return;
    const t = setInterval(() => tick((n) => n + 1), 15_000);
    return () => clearInterval(t);
  }, [state.status]);

  const base = cn('flex items-center gap-1.5 text-xs font-medium', className);

  switch (state.status) {
    case 'dirty':
      return (
        <span className={cn(base, 'text-amber-700')} role="status">
          <CircleDashed className="h-3.5 w-3.5" aria-hidden />
          Unsaved changes
        </span>
      );
    case 'saving':
      return (
        <span className={cn(base, 'text-muted-foreground')} role="status">
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
          Saving…
        </span>
      );
    case 'publishing':
      return (
        <span className={cn(base, 'text-muted-foreground')} role="status">
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
          Publishing…
        </span>
      );
    case 'saved':
      return (
        <span className={cn(base, 'text-emerald-700')} role="status">
          <Check className="h-3.5 w-3.5" aria-hidden />
          Saved {relativeTime(state.at)}
        </span>
      );
    case 'published':
      return (
        <span className={cn(base, 'text-emerald-700')} role="status">
          <Check className="h-3.5 w-3.5" aria-hidden />
          Published {relativeTime(state.at)}
        </span>
      );
    case 'error':
      return (
        <span className={cn(base, 'text-destructive')} role="alert">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>{state.message}</span>
          {onRetry ? (
            <Button variant="link" size="sm" className="h-auto p-0 text-xs" onClick={onRetry}>
              Retry
            </Button>
          ) : null}
        </span>
      );
    default:
      return null;
  }
}
