'use client';

import { useState } from 'react';
import { Check, Copy, Tag, Truck } from 'lucide-react';
import type { ProductOffers } from '@repo/types';
import { formatPrice } from '@/lib/format';

interface ProductOffersProps {
  offers: ProductOffers;
}

function CouponRow({ code, description }: { code: string; description: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    // A coupon should look like a coupon: dashed ticket edge, the code in a
    // bold chip, one obvious Copy action.
    <li className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-spark-600/60 bg-spark-500/10 px-3 py-2.5">
      <div className="flex min-w-0 items-start gap-2.5 text-sm">
        <Tag className="mt-0.5 h-4 w-4 shrink-0 text-spark-700" aria-hidden />
        <span className="min-w-0 space-y-0.5">
          <strong className="block font-mono text-sm font-bold tracking-wide text-surface-ink">{code}</strong>
          <span className="block text-xs leading-snug text-surface-ink-muted">{description}</span>
        </span>
      </div>
      <button
        type="button"
        onClick={copy}
        className="flex h-9 shrink-0 items-center gap-1 rounded-full border border-surface-ink/15 bg-white px-3 text-xs font-bold text-surface-ink shadow-sm transition-colors hover:border-surface-ink"
        aria-label={`Copy code ${code}`}
      >
        {copied ? (
          <>
            <Check className="h-3.5 w-3.5 text-forest-600" /> Copied
          </>
        ) : (
          <>
            <Copy className="h-3.5 w-3.5" /> Copy
          </>
        )}
      </button>
    </li>
  );
}

export function ProductOffers({ offers }: ProductOffersProps) {
  const { coupons, freeShippingThreshold } = offers;
  if (!coupons.length && !freeShippingThreshold) return null;

  return (
    <section className="rounded-2xl border border-surface-ink/8 bg-white p-4 lg:rounded-none lg:border-0 lg:bg-transparent lg:px-0 lg:py-4">
      <h2 className="mb-3 text-sm font-bold text-surface-ink">Offers for you</h2>
      <ul className="space-y-2">
        {freeShippingThreshold != null && (
          <li className="flex items-center gap-2.5 rounded-xl bg-forest-500/10 px-3 py-2.5 text-sm">
            <Truck className="h-4 w-4 shrink-0 text-forest-600" aria-hidden />
            <span className="font-medium text-forest-600">
              {/* "or more", not "above": an order of exactly the threshold qualifies. */}
              Free delivery on orders of {formatPrice(freeShippingThreshold)} or more
            </span>
          </li>
        )}
        {coupons.map((c) => (
          <CouponRow key={c.code} code={c.code} description={c.description} />
        ))}
      </ul>
    </section>
  );
}
