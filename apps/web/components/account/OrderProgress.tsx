import { AlertTriangle, Check, CircleDot, PackageCheck, RotateCcw, Truck } from 'lucide-react';
import { CUSTOMER_STEPS, CUSTOMER_STEP_LABELS, formatArrivalDate, type CustomerTracking } from '@repo/types';
import { cn } from '@/lib/utils';

const EXCEPTION_TEXT: Record<NonNullable<CustomerTracking['exception']>, string> = {
  delivery_failed: 'Delivery attempt failed — the courier will try again',
  returning: 'Returning to Khilona Junction',
  cancelled: 'Cancelled',
  on_hold: 'Action needed',
};

/**
 * Ordered → Packed → Shipped → Out for delivery → Delivered, with the current
 * step highlighted. Every state is text plus an icon, never colour alone, and
 * changes are announced (aria-live) when the order refreshes.
 */
export function OrderProgress({ tracking, compact = false }: { tracking: CustomerTracking; compact?: boolean }) {
  const arriving = tracking.step !== 'delivered' && !tracking.exception ? formatArrivalDate(tracking.expectedDeliveryOn) : null;
  const current = CUSTOMER_STEP_LABELS[CUSTOMER_STEPS[tracking.stepIndex] ?? 'ordered'];
  return (
    <div className={cn('space-y-2', compact && 'space-y-1')}>
      <p className="sr-only" aria-live="polite">
        {tracking.exception ? EXCEPTION_TEXT[tracking.exception] : `${current}${arriving ? `, arriving by ${arriving}` : ''}`}
      </p>
      <ol className="grid grid-cols-5 gap-1" aria-label="Order progress">
        {CUSTOMER_STEPS.map((step, i) => {
          const state = i < tracking.stepIndex || (i === tracking.stepIndex && step === 'delivered') ? 'done' : i === tracking.stepIndex ? 'current' : 'upcoming';
          return (
            <li key={step} className="flex min-w-0 flex-col items-center text-center" aria-current={state === 'current' ? 'step' : undefined}>
              <span className="relative flex w-full items-center justify-center">
                {i > 0 ? <span className={cn('absolute right-1/2 top-1/2 h-0.5 w-full -translate-y-1/2', i <= tracking.stepIndex ? 'bg-joy-600' : 'bg-border')} aria-hidden /> : null}
                <span
                  className={cn(
                    'relative z-[1] flex items-center justify-center rounded-full',
                    compact ? 'h-5 w-5' : 'h-7 w-7',
                    state === 'done' && 'bg-joy-600 text-white',
                    state === 'current' && 'bg-joy-600 text-white ring-4 ring-joy-100',
                    state === 'upcoming' && 'border border-border bg-card text-muted-foreground',
                  )}
                  aria-hidden
                >
                  {state === 'done' ? <Check className="h-3.5 w-3.5" /> : step === 'shipped' || step === 'out_for_delivery' ? <Truck className="h-3.5 w-3.5" /> : step === 'packed' ? <PackageCheck className="h-3.5 w-3.5" /> : <CircleDot className="h-3 w-3" />}
                </span>
              </span>
              <span className={cn('mt-1 text-[11px] leading-tight', state === 'current' ? 'font-semibold text-foreground' : 'text-muted-foreground', compact && 'hidden sm:block')}>
                {CUSTOMER_STEP_LABELS[step]}
                <span className="sr-only">{state === 'done' ? ' — done' : state === 'current' ? ' — current step' : ' — not yet'}</span>
              </span>
            </li>
          );
        })}
      </ol>
      {tracking.exception ? (
        <p className={cn('flex items-center gap-1.5 text-sm font-semibold', tracking.exception === 'returning' ? 'text-sunrise-700' : 'text-ember-700')}>
          {tracking.exception === 'returning' ? <RotateCcw className="h-4 w-4" aria-hidden /> : <AlertTriangle className="h-4 w-4" aria-hidden />}
          {EXCEPTION_TEXT[tracking.exception]}
        </p>
      ) : arriving ? (
        <p className="text-sm font-semibold text-foreground">Arriving by {arriving}</p>
      ) : null}
    </div>
  );
}
