import { Tag, Truck } from 'lucide-react';
import type { ProductOffers } from '@repo/types';
import { formatPrice } from '@/lib/format';

interface ProductOffersProps {
  offers: ProductOffers;
}

export function ProductOffers({ offers }: ProductOffersProps) {
  const { coupons, freeShippingThreshold } = offers;
  if (!coupons.length && !freeShippingThreshold) return null;

  return (
    <section className="space-y-3 rounded-xl border bg-card p-4">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Offers</h2>
      <ul className="space-y-2">
        {freeShippingThreshold != null && (
          <li className="flex items-start gap-2 text-sm">
            <Truck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <span>Free shipping on orders above {formatPrice(freeShippingThreshold)}</span>
          </li>
        )}
        {coupons.map((c) => (
          <li key={c.code} className="flex items-start gap-2 text-sm">
            <Tag className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <span>
              <strong className="font-mono">{c.code}</strong> — {c.description}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
