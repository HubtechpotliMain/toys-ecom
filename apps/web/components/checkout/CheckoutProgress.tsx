'use client';

import { cn } from '@/lib/utils';
import type { CheckoutStep } from '@repo/types';

const STEPS: { id: CheckoutStep; label: string }[] = [
  { id: 'address', label: 'Address' },
  { id: 'delivery', label: 'Delivery' },
  { id: 'payment', label: 'Payment' },
  { id: 'review', label: 'Review' },
];

export function CheckoutProgress({ current }: { current: CheckoutStep }) {
  const currentIdx = STEPS.findIndex((s) => s.id === current);
  return (
    <nav aria-label="Checkout progress" className="mb-8">
      <ol className="flex flex-wrap gap-2 sm:gap-0">
        {STEPS.map((step, i) => (
          <li key={step.id} className="flex items-center">
            <span
              className={cn(
                'flex h-8 min-w-8 items-center justify-center rounded-full px-2 text-xs font-medium sm:text-sm',
                i <= currentIdx ? 'bg-spark-500 text-white' : 'bg-muted text-muted-foreground',
              )}
              aria-current={step.id === current ? 'step' : undefined}
            >
              {i + 1}
            </span>
            <span className={cn('ml-2 hidden text-sm sm:inline', i <= currentIdx ? 'font-medium' : 'text-muted-foreground')}>
              {step.label}
            </span>
            {i < STEPS.length - 1 && <span className="mx-3 hidden h-px w-8 bg-border sm:block" aria-hidden />}
          </li>
        ))}
      </ol>
    </nav>
  );
}
