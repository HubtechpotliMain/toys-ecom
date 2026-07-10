'use client';

import { memo } from 'react';
import { Minus, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';

interface QuantityControlProps {
  quantity: number;
  maxQuantity?: number;
  onDecrease: () => void;
  onIncrease: () => void;
  className?: string;
}

export const QuantityControl = memo(function QuantityControl({
  quantity,
  maxQuantity,
  onDecrease,
  onIncrease,
  className,
}: QuantityControlProps) {
  const atMax = maxQuantity != null && quantity >= maxQuantity;

  return (
    <div className={cn('flex items-center gap-1', className)} role="group" aria-label="Quantity">
      <button
        type="button"
        onClick={onDecrease}
        disabled={quantity <= 1}
        aria-label="Decrease quantity"
        className={cn(
          'flex h-9 w-9 items-center justify-center rounded-full border border-border/60',
          'transition-colors duration-swift hover:bg-surface-mist',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500',
          'disabled:cursor-not-allowed disabled:opacity-40',
        )}
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <span
        className="min-w-[2rem] text-center text-sm font-semibold tabular-nums"
        aria-live="polite"
        aria-atomic="true"
      >
        {quantity}
      </span>
      <button
        type="button"
        onClick={onIncrease}
        disabled={atMax}
        aria-label="Increase quantity"
        className={cn(
          'flex h-9 w-9 items-center justify-center rounded-full border border-border/60',
          'transition-colors duration-swift hover:bg-surface-mist',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500',
          'disabled:cursor-not-allowed disabled:opacity-40',
        )}
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
});
