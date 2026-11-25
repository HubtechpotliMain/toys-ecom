import { ArrowDown, BadgePercent } from 'lucide-react';
import { formatPrice } from '@/lib/format';
import { formatSavings } from './utils';

interface ProductPricingProps {
  price: string;
  compareAt: string | null;
  discount: number | null;
}

/**
 * Price must read in under a second — one loud number, everything else quiet.
 *
 * Laid out the way Indian shoppers already read prices on the big apps: the
 * green "↓20%" first, then the selling price, then the struck-through MRP with
 * its label. The saving gets its own tinted pill, because "you save ₹100" is
 * the line that actually tips a parent from browsing to buying.
 *
 * The exact GST rate lives in the specifications tab; this block carries the
 * standard all-inclusive-price disclosure instead.
 */
export function ProductPricing({ price, compareAt, discount }: ProductPricingProps) {
  const savings = compareAt ? Math.max(0, parseFloat(compareAt) - parseFloat(price)) : 0;
  const hasDiscount = discount != null && discount > 0;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-end gap-x-2.5 gap-y-1">
        {hasDiscount && (
          <span className="inline-flex items-center text-[1.375rem] font-bold leading-none text-forest-600">
            <ArrowDown className="h-5 w-5" strokeWidth={3} aria-hidden />
            {discount}%
            <span className="sr-only"> off</span>
          </span>
        )}
        <span className="font-display text-[2rem] font-extrabold leading-none tracking-tight text-surface-ink">
          {formatPrice(price)}
        </span>
        {compareAt && (
          <span className="pb-0.5 text-sm text-surface-ink-muted">
            MRP <span className="line-through">{formatPrice(compareAt)}</span>
          </span>
        )}
      </div>
      {savings > 0 && (
        <p className="inline-flex items-center gap-1.5 rounded-lg bg-forest-500/10 px-2.5 py-1 text-sm font-semibold text-forest-600">
          <BadgePercent className="h-4 w-4 shrink-0" aria-hidden />
          You save {formatSavings(savings)} on this toy
        </p>
      )}
      <p className="text-xs text-surface-ink-muted">Inclusive of all taxes</p>
    </div>
  );
}
