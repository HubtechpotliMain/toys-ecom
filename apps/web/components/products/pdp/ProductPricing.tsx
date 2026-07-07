import { Badge } from '@repo/ui/badge';
import { formatPrice } from '@/lib/format';
import { formatSavings } from './utils';

interface ProductPricingProps {
  price: string;
  compareAt: string | null;
  discount: number | null;
  gstRate: string;
}

export function ProductPricing({ price, compareAt, discount, gstRate }: ProductPricingProps) {
  const savings = compareAt ? Math.max(0, parseFloat(compareAt) - parseFloat(price)) : 0;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-baseline gap-3">
        <span className="text-3xl font-bold text-primary">{formatPrice(price)}</span>
        {compareAt && (
          <span className="text-lg text-muted-foreground line-through">{formatPrice(compareAt)}</span>
        )}
        {discount != null && discount > 0 && (
          <Badge variant="destructive">{discount}% off</Badge>
        )}
      </div>
      {savings > 0 && (
        <p className="text-sm font-medium text-green-700">You save {formatSavings(savings)}</p>
      )}
      <p className="text-xs text-muted-foreground">Inclusive of GST ({gstRate}%)</p>
      <Badge variant="outline" className="text-xs font-normal">EMI options coming soon</Badge>
    </div>
  );
}
