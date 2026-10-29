'use client';

import { AlertTriangle, CheckCircle2, CircleDashed, FileClock, Loader2, Sparkles } from 'lucide-react';
import { cn } from '@repo/ui/utils';
import type { GenerationState } from './bulk-seo-types';

interface Props {
  state: GenerationState;
  /** Why the last run failed (shown as a tooltip and under the badge). */
  error?: string | null;
  pendingDrafts?: number;
  onReview?: () => void;
}

const META: Record<GenerationState, { label: string; hint: string; className: string }> = {
  generating: {
    label: 'Generating…',
    hint: 'The AI is writing this product’s SEO right now. This updates by itself.',
    className: 'border-blue-200 bg-blue-50 text-blue-800',
  },
  draft_ready: {
    label: 'Draft ready',
    hint: 'The AI finished. Open the Review tab to approve, edit or reject it. Nothing is live yet.',
    className: 'border-emerald-300 bg-emerald-50 text-emerald-800',
  },
  failed: {
    label: 'Failed',
    hint: 'The last attempt failed. Select the product and generate again.',
    className: 'border-red-200 bg-red-50 text-red-800',
  },
  approved: {
    label: 'Approved · live',
    hint: 'A reviewed AI draft was approved and is live on the storefront.',
    className: 'border-slate-200 bg-slate-50 text-slate-700',
  },
  generated: {
    label: 'Generated',
    hint: 'AI drafts were generated earlier but none is waiting (rejected or replaced).',
    className: 'border-slate-200 bg-slate-50 text-slate-600',
  },
  never: {
    label: 'Not generated',
    hint: 'AI has never written SEO for this product.',
    className: 'border-dashed border-slate-300 text-slate-500',
  },
};

/**
 * One glanceable status per product so the team never has to refresh and guess:
 * spinner while the AI works, green when a draft is waiting, red with the reason when it failed.
 */
export function AiStatusBadge({ state, error, pendingDrafts, onReview }: Props) {
  const m = META[state];
  const Icon = {
    generating: Loader2,
    draft_ready: FileClock,
    failed: AlertTriangle,
    approved: CheckCircle2,
    generated: Sparkles,
    never: CircleDashed,
  }[state];

  const badge = (
    <span
      title={error ? `${m.hint}\n\n${error}` : m.hint}
      data-state={state}
      className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium', m.className)}
    >
      <Icon className={cn('h-3.5 w-3.5', state === 'generating' && 'animate-spin')} aria-hidden />
      {m.label}
      {state === 'draft_ready' && (pendingDrafts ?? 0) > 0 && (
        <span className="rounded-full bg-emerald-600 px-1.5 text-[10px] leading-4 text-white">{pendingDrafts}</span>
      )}
    </span>
  );

  return (
    <div className="flex flex-col items-start gap-1">
      {state === 'draft_ready' && onReview ? (
        <button type="button" onClick={onReview} className="rounded-full hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {badge}
        </button>
      ) : (
        badge
      )}
      {state === 'generating' && <span className="sr-only" role="status">Generating</span>}
      {state === 'failed' && error && (
        <span className="line-clamp-2 max-w-[220px] text-xs text-red-700">{error}</span>
      )}
    </div>
  );
}
