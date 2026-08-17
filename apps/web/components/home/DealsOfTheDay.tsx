'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Clock, ArrowRight } from 'lucide-react';
import { ProductCard } from '@/components/products/ProductCard';
import { toProductCardProduct } from '@/lib/product-view/adapters';
import type { CardView } from '@repo/types';
import { cn } from '@/lib/utils';

interface DealsOfTheDayProps {
  products: CardView[];
}

function useCountdown() {
  const [timeLeft, setTimeLeft] = useState('');

  useEffect(() => {
    const tick = () => {
      const now = new Date();
      const endOfDay = new Date(now);
      endOfDay.setHours(23, 59, 59, 999);
      const diff = endOfDay.getTime() - now.getTime();

      if (diff <= 0) {
        setTimeLeft('00:00:00');
        return;
      }

      const hours = Math.floor(diff / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);

      setTimeLeft(
        `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`,
      );
    };

    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, []);

  return timeLeft;
}

export function DealsOfTheDay({ products }: DealsOfTheDayProps) {
  const countdown = useCountdown();

  const dealProducts = products.filter((p) => {
    const compare = Number(p.pricing?.compareAtPrice);
    const price = Number(p.pricing?.sellingPrice);
    return Number.isFinite(compare) && Number.isFinite(price) && compare > price;
  });

  if (!dealProducts.length) return null;

  return (
    // Brand-yellow tint (not cream) — Deals needs its own identity in the
    // homepage's visual rhythm, distinct from New Arrivals' cream editorial band.
    <section className="bg-spark-500/[0.06] py-mp-16 md:py-mp-24">
      <div className="mp-container">
        {/* Section header */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="mp-section-title">Deals of the Day</h2>
            <div
              className={cn(
                'inline-flex items-center gap-mp-3 rounded-mp-sm px-mp-7 py-mp-3',
                'bg-ember-500 text-white text-mp-sm font-semibold',
              )}
              aria-live="polite"
              aria-label={`Time remaining: ${countdown}`}
            >
              <Clock className="h-3.5 w-3.5" aria-hidden />
              <span>{countdown || '00:00:00'}</span>
            </div>
          </div>
          <Link
            href="/products?sort=discount"
            className="mp-link inline-flex items-center gap-1 text-mp-md font-medium"
          >
            View All Deals
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* Static product grid — 3 columns desktop, 2 columns mobile */}
        <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 md:gap-4 lg:gap-5">
          {dealProducts.map((product, i) => (
            <ProductCard
              key={product.id}
              product={toProductCardProduct(product)}
              priority={i < 3}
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
