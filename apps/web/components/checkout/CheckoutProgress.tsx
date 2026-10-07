'use client';

import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { STEP_HEADING_ID } from './CheckoutUI';
import type { CheckoutStep } from '@repo/types';

/**
 * `heading` names the step in full and is the page's working heading; `label`
 * is the short form used in the stage list, where four names share one row.
 */
const STEPS: { id: CheckoutStep; label: string; heading: string }[] = [
  { id: 'address', label: 'Address', heading: 'Shipping address' },
  { id: 'delivery', label: 'Delivery', heading: 'Delivery' },
  { id: 'payment', label: 'Payment', heading: 'Payment method' },
  { id: 'review', label: 'Review', heading: 'Review your order' },
];

/**
 * Checkout progress.
 *
 * Reads the step the shell is already on — it has no state and cannot move the
 * flow. Two answers, in this order: *where am I* (the named step and its
 * position), then *what is left* (the rail, and on wider screens the labels).
 *
 * The numbered pills it replaces answered neither: "1 2 3 4" names nothing, and
 * four identical circles gave the current step no more weight than the rest.
 */
export function CheckoutProgress({ current }: { current: CheckoutStep }) {
  const idx = Math.max(0, STEPS.findIndex((s) => s.id === current));
  const step = STEPS[idx]!;

  return (
    <nav aria-label="Checkout progress" className="mb-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2
          id={STEP_HEADING_ID}
          className="text-[22px] font-bold leading-tight tracking-[-0.02em] text-surface-ink sm:text-[26px]"
        >
          {step.heading}
        </h2>
        <p className="shrink-0 text-[13px] font-medium tabular-nums text-surface-ink-muted">
          Step {idx + 1} of {STEPS.length}
        </p>
      </div>

      {/* The rail. One continuous track, filled to the current step — a shape
          the eye reads in a glance, unlike four separate pills. */}
      <ol className="mt-3 flex gap-1.5" role="list">
        {STEPS.map((s, i) => (
          <li key={s.id} className="h-1 flex-1 overflow-hidden rounded-full bg-border">
            <span
              aria-hidden
              className={cn(
                'block h-full rounded-full bg-spark-500 transition-[width] duration-300 ease-out',
                i <= idx ? 'w-full' : 'w-0',
              )}
            />
          </li>
        ))}
      </ol>

      {/* Named stages. Hidden on phones, where the heading above already names
          the current step and four labels would only add width pressure. */}
      <ol className="mt-2 hidden justify-between gap-2 sm:flex">
        {STEPS.map((s, i) => (
          <li
            key={s.id}
            aria-current={s.id === current ? 'step' : undefined}
            className={cn(
              'flex min-w-0 flex-1 items-center gap-1.5 text-[13px]',
              i < idx ? 'text-surface-ink-muted' : null,
              i === idx ? 'font-semibold text-surface-ink' : null,
              i > idx ? 'text-surface-ink-muted/70' : null,
            )}
          >
            {i < idx ? (
              <Check className="h-3.5 w-3.5 shrink-0 text-forest-600" aria-hidden />
            ) : null}
            <span className="truncate">{s.label}</span>
          </li>
        ))}
      </ol>

      {/* The one unambiguous announcement for assistive tech. */}
      <p className="sr-only" aria-live="polite">
        Step {idx + 1} of {STEPS.length}: {step.heading}
      </p>
    </nav>
  );
}
