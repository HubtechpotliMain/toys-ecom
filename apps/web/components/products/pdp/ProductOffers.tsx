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
    <li className="flex items-center justify-between gap-3 py-2">
      <div className="flex min-w-0 items-start gap-2 text-sm">
        <Tag className="mt-0.5 h-4 w-4 shrink-0 text-spark-600" aria-hidden />
        <span className="min-w-0">
          <strong className="font-mono text-surface-ink">{code}</strong>{' '}
          <span className="text-surface-ink-muted">— {description}</span>
        </span>
      </div>
      <button
        type="button"
        onClick={copy}
        className="flex shrink-0 items-center gap-1 text-xs font-semibold text-surface-ink-muted transition-colors hover:text-surface-ink"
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
      <h2 className="mb-1 text-xs font-semibold uppercase tracking-[0.08em] text-surface-ink-muted">
        Today&apos;s Offers
      </h2>
      <ul className="divide-y divide-surface-ink/8">
        {freeShippingThreshold != null && (
          <li className="flex items-start gap-2 py-2 text-sm">
            <Truck className="mt-0.5 h-4 w-4 shrink-0 text-spark-600" />
            <span className="text-surface-ink-muted">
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
