import type { ReactNode } from 'react';
import { Check, Circle, Lock } from 'lucide-react';
import { cn } from '@/lib/utils';

export type FulfillmentStepState = 'done' | 'current' | 'upcoming';

export interface FulfillmentStep {
  key: string;
  title: string;
  /** Short status line shown under the title once relevant (e.g. warehouse id, AWB code). */
  meta?: ReactNode;
  state: FulfillmentStepState;
  /** The primary action for this step — only rendered while state === 'current'. */
  action?: ReactNode;
  /** Extra content (e.g. a courier picker) shown only while state === 'current'. */
  extra?: ReactNode;
}

/**
 * Sequential fulfillment pipeline, Flipkart/Amazon-style: every stage is always
 * visible so the admin can see the full journey at a glance, but only the
 * current stage exposes an action button — completed stages are locked behind
 * a checkmark (can't be re-triggered by an accidental second click) and future
 * stages are visibly disabled until their turn. There's no "undo" button
 * because the underlying pipeline has none: once a stage fires it's final,
 * short of cancelling the order — see the note rendered by the caller.
 */
export function FulfillmentStepper({ steps }: { steps: FulfillmentStep[] }) {
  return (
    <ol className="space-y-0">
      {steps.map((step, i) => {
        const isLast = i === steps.length - 1;
        return (
          <li key={step.key} className="relative flex gap-3 pb-4 last:pb-0">
            {!isLast ? (
              <span
                aria-hidden
                className={cn(
                  'absolute left-[15px] top-8 h-[calc(100%-1.5rem)] w-px',
                  step.state === 'done' ? 'bg-success' : 'bg-border',
                )}
              />
            ) : null}

            <span
              className={cn(
                'relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-xs font-semibold',
                step.state === 'done' && 'border-success bg-success text-success-foreground',
                step.state === 'current' && 'border-primary bg-primary/10 text-primary',
                step.state === 'upcoming' && 'border-border bg-muted text-muted-foreground',
              )}
            >
              {step.state === 'done' ? (
                <Check className="h-4 w-4" />
              ) : step.state === 'upcoming' ? (
                <Lock className="h-3.5 w-3.5" />
              ) : (
                <Circle className="h-3 w-3 fill-current" />
              )}
            </span>

            <div className="min-w-0 flex-1 pt-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <p
                  className={cn(
                    'font-medium',
                    step.state === 'upcoming' && 'text-muted-foreground',
                  )}
                >
                  {step.title}
                </p>
                {step.state === 'done' ? (
                  <span className="rounded-full bg-success/10 px-2 py-0.5 text-xs font-medium text-success">
                    Done
                  </span>
                ) : null}
              </div>
              {step.meta ? <div className="mt-1 text-sm text-muted-foreground">{step.meta}</div> : null}
              {step.state === 'current' && (step.action || step.extra) ? (
                <div className="mt-3 space-y-3">
                  {step.extra}
                  {step.action}
                </div>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
