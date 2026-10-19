import { AlertTriangle, Check, XCircle } from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '@repo/ui/utils';
import { buildOrderProgress, type ProgressEvent, type ProgressStep } from './order-progress-model';

function when(iso: string | null) {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : format(d, 'dd MMM, hh:mm a');
}

function Dot({ step, index }: { step: ProgressStep; index: number }) {
  const base = 'relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold';
  switch (step.state) {
    case 'done':
      return (
        <span className={cn(base, 'bg-green-700 text-white')}>
          <Check className="h-4 w-4" aria-hidden />
        </span>
      );
    case 'current':
      return (
        <span className={cn(base, 'border-2 border-primary bg-primary/20 text-foreground ring-4 ring-primary/20')}>
          <span className="h-2.5 w-2.5 rounded-full bg-primary" />
        </span>
      );
    case 'failed':
      return (
        <span className={cn(base, 'bg-red-600 text-white')}>
          <XCircle className="h-4 w-4" aria-hidden />
        </span>
      );
    case 'warning':
      return (
        <span className={cn(base, 'bg-amber-700 text-white')}>
          <AlertTriangle className="h-4 w-4" aria-hidden />
        </span>
      );
    default:
      return <span className={cn(base, 'border-2 border-border bg-muted text-muted-foreground')}>{index + 1}</span>;
  }
}

const STATE_WORD: Record<ProgressStep['state'], string> = {
  done: 'completed',
  current: 'in progress',
  upcoming: 'not reached',
  failed: 'stopped',
  warning: 'needs attention',
};

/**
 * Where the order is on its journey. Reads as a horizontal tracker on wide
 * screens (the Amazon / Flipkart pattern) and a compact vertical list on a
 * phone, so it never forces sideways scrolling. Times are the first moment each
 * stage was reached; stages not reached show none.
 */
export function OrderProgressTracker({
  status,
  createdAt,
  history,
  shipmentStatus,
}: {
  status: string;
  createdAt: string;
  history: ProgressEvent[];
  shipmentStatus?: string | null;
}) {
  const steps = buildOrderProgress({ status, createdAt, history, shipmentStatus });
  return (
    <nav aria-label="Order progress" className="rounded-2xl border border-black/[0.08] bg-card px-4 py-3 shadow-soft">
      <ol className="flex flex-col gap-3 sm:flex-row sm:gap-0">
        {steps.map((step, i) => {
          const last = i === steps.length - 1;
          const time = when(step.at);
          return (
            <li key={step.key} className="relative flex min-w-0 flex-1 items-start gap-3 sm:flex-col sm:items-center sm:gap-1.5 sm:text-center" aria-current={step.state === 'current' ? 'step' : undefined}>
              {!last ? (
                <>
                  {/* connector: vertical on phones, horizontal from sm up */}
                  <span aria-hidden className={cn('absolute left-4 top-8 h-[calc(100%-0.5rem)] w-0.5 sm:hidden', step.state === 'done' ? 'bg-green-700' : 'bg-border')} />
                  <span aria-hidden className={cn('absolute left-1/2 top-4 hidden h-0.5 w-full sm:block', step.state === 'done' ? 'bg-green-700' : 'bg-border')} />
                </>
              ) : null}
              <Dot step={step} index={i} />
              <div className="min-w-0 sm:px-1">
                <p
                  className={cn(
                    'text-[13px] font-semibold leading-tight',
                    step.state === 'upcoming' && 'text-muted-foreground',
                    step.state === 'failed' && 'text-red-700 dark:text-red-300',
                    step.state === 'warning' && 'text-amber-800 dark:text-amber-300',
                  )}
                >
                  {step.label}
                  <span className="sr-only"> — {STATE_WORD[step.state]}</span>
                </p>
                {time ? (
                  <p className="mt-0.5 text-[11px] text-muted-foreground">{time}</p>
                ) : step.hint ? (
                  <p className="mt-0.5 text-[11px] font-medium text-foreground/70">{step.hint}</p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
