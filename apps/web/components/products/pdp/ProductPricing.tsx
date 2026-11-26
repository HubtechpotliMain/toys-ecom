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
 * One baseline row, in the order an Indian shopper reads it on every big app:
 * selling price, the labelled and struck-through MRP, then the discount in
 * green. The rupee saving shares the line below with the tax disclosure, so the
 * block is two lines tall instead of four — on a 360px phone that is the
 * difference between the Buy button being on the first screen or not.
 *
 * Green carries the saving and nothing else here: no tinted pill, no icon. The
 * exact GST rate lives in the specifications tab.
 */
export function ProductPricing({ price, compareAt, discount }: ProductPricingProps) {
  const savings = compareAt ? Math.max(0, parseFloat(compareAt) - parseFloat(price)) : 0;
  const hasDiscount = discount != null && discount > 0;

  return (
    <div className="space-y-1">
      <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span className="font-display text-[1.75rem] font-bold leading-none tracking-tight text-surface-ink md:text-[2rem]">
          {formatPrice(price)}
        </span>
        {compareAt ? (
          <span className="text-sm text-surface-ink-muted">
            MRP <span className="line-through">{formatPrice(compareAt)}</span>
          </span>
        ) : null}
        {hasDiscount ? <span className="text-sm font-bold text-forest-600">{discount}% off</span> : null}
      </p>
      <p className="text-xs text-surface-ink-muted">
        {savings > 0 ? (
          <>
            <span className="font-semibold text-forest-600">You save {formatSavings(savings)}</span>
            <span aria-hidden> · </span>
          </>
        ) : null}
        Inclusive of all taxes
      </p>
    </div>
  );
}
