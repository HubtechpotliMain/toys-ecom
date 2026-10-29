'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { ProductCard } from '@/components/products/ProductCard';
import { toProductCardProduct } from '@/lib/product-view/adapters';
import type { CardView } from '@repo/types';

interface DealsOfTheDayProps {
  products: CardView[];
}

const MAX_DEAL_CARDS = 12;

export function DealsOfTheDay({ products }: DealsOfTheDayProps) {
  // The rail scrolls horizontally, so anything past a dozen cards is HTML the
  // visitor never reaches (the unbounded list put 33 cards / ~240 KB of markup
  // into the homepage). Deals are curated by discount, largest first.
  const dealProducts = products
    .filter((p) => {
      const compare = Number(p.pricing?.compareAtPrice);
      const price = Number(p.pricing?.sellingPrice);
      return Number.isFinite(compare) && Number.isFinite(price) && compare > price;
    })
    .sort(
      (a, b) =>
        Number(b.pricing?.compareAtPrice) / Number(b.pricing?.sellingPrice) -
        Number(a.pricing?.compareAtPrice) / Number(a.pricing?.sellingPrice),
    )
    .slice(0, MAX_DEAL_CARDS);

  if (!dealProducts.length) return null;

  return (
    // Brand-yellow tint (not cream) — Deals needs its own identity in the
    // homepage's visual rhythm, distinct from New Arrivals' cream editorial band.
    <section className="bg-spark-500/[0.06] py-8 md:py-12">
      <div className="mp-container">
        {/* Section header */}
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            {/* No countdown: the old timer just ran to local midnight every day and was not
                tied to any real offer end date — false urgency we must not show. */}
            <h2 className="text-section-title">Top Deals</h2>
          </div>
          <Link
            href="/products?sort=discount"
            className="shrink-0 self-start pt-0.5 inline-flex items-center gap-1 text-sm font-semibold text-foreground hover:opacity-70 transition-opacity"
          >
            View all
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* Static product grid — 3 columns desktop, 2 columns mobile */}
        <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 md:gap-4 lg:gap-5">
          {dealProducts.map((product) => (
            <ProductCard
              key={product.id}
              product={toProductCardProduct(product)}
              showWishlist
              showBadge
              showQuickView
            />
          ))}
        </div>
      </div>
    </section>
  );
}
