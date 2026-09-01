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
 * The exact GST rate used to be printed here as "Inclusive of GST (18.00%)".
 * Above the fold on a phone that is a technical detail competing with the
 * buy decision, so the rate now lives in the specifications tab and this line
 * carries the standard Indian all-inclusive-price disclosure instead.
 */
export function ProductPricing({ price, compareAt, discount }: ProductPricingProps) {
  const savings = compareAt ? Math.max(0, parseFloat(compareAt) - parseFloat(price)) : 0;

  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-baseline gap-2.5">
        <span className="font-display text-[2rem] font-bold leading-none tracking-tight text-surface-ink">
          {formatPrice(price)}
        </span>
        {compareAt && (
          <span className="text-base text-surface-ink-muted line-through">{formatPrice(compareAt)}</span>
        )}
        {discount != null && discount > 0 && (
          <span className="rounded-sm bg-joy-600/10 px-1.5 py-0.5 text-xs font-bold text-joy-600">
            {discount}% OFF
          </span>
        )}
      </div>
      {savings > 0 && (
        <p className="text-sm font-medium text-forest-600">You save {formatSavings(savings)}</p>
      )}
      <p className="text-xs text-surface-ink-muted">Inclusive of all taxes</p>
    </div>
  );
}
