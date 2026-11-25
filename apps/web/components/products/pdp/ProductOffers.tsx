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
    // The clipboard API is missing or blocked in some in-app browsers; the code
    // is printed right beside the button, so failing quietly loses nothing.
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* code stays visible to copy by hand */
    }
  };

  return (
    // A coupon should look like a coupon: dashed ticket edge, the code in a
    // bold chip, one obvious Copy action.
    // The pale yellow is brand tint on a small highlight, never text colour.
    <li className="flex items-center justify-between gap-3 rounded-lg border border-dashed border-surface-ink/30 bg-spark-50 py-2 pl-3 pr-2">
      <div className="flex min-w-0 items-start gap-2.5 text-sm">
        <Tag className="mt-0.5 h-4 w-4 shrink-0 text-surface-ink" aria-hidden />
        <span className="min-w-0 space-y-0.5">
          <strong className="block font-mono text-sm font-bold tracking-wide text-surface-ink">{code}</strong>
          <span className="block text-xs leading-snug text-surface-ink-muted">{description}</span>
        </span>
      </div>
      <button
        type="button"
        onClick={copy}
        className="flex h-11 shrink-0 items-center gap-1 rounded-lg px-3 text-xs font-bold text-surface-ink transition-colors hover:bg-white"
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
    <section className="py-4">
      <h2 className="mb-2.5 text-sm font-semibold text-surface-ink">Offers</h2>
      <ul className="space-y-2">
        {freeShippingThreshold != null && (
          <li className="flex items-center gap-2.5 text-sm">
            <Truck className="h-4 w-4 shrink-0 text-surface-ink-muted" aria-hidden />
            <span className="text-surface-ink">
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
