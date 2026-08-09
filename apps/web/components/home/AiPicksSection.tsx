'use client';

import Link from 'next/link';
import { Sparkles, ArrowRight } from 'lucide-react';
import { ProductCarousel } from '@/components/products/ProductCarousel';
import { useRecommendations } from '@/hooks/use-recommendations';
import { cn } from '@/lib/utils';

/**
 * AI-powered product recommendations section.
 * Subtle AI branding — enhances the marketplace, doesn't dominate it.
 */
export function AiPicksSection() {
  const { data: recommendations, isLoading } = useRecommendations('ai_recommendations');
  const products = recommendations ?? [];

  if (!isLoading && !products.length) return null;

  return (
    <section className="py-mp-16 md:py-mp-24">
      <div className="mp-container">
        {/* Section header */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles
              className="h-4 w-4 text-wonder-500"
              aria-hidden
            />
            <h2 className="mp-section-title">AI Picks for You</h2>
          </div>
          <Link
            href="/products?featured=ai"
            className="mp-link inline-flex items-center gap-1 text-mp-md font-medium"
          >
            View All
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <p className="mp-section-subtitle mb-4">
          Personalized recommendations based on your interests
        </p>

        {/* Loading skeleton */}
        {isLoading && (
          <div className="grid grid-cols-2 gap-mp-6 sm:grid-cols-3 lg:grid-cols-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="mp-card animate-pulse"
              >
                <div className="aspect-[4/5] bg-surface-mist" />
                <div className="space-y-2 p-mp-6">
                  <div className="h-2 w-12 rounded bg-surface-mist" />
                  <div className="h-3 w-full rounded bg-surface-mist" />
                  <div className="h-3 w-2/3 rounded bg-surface-mist" />
                  <div className="h-4 w-16 rounded bg-surface-mist" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Product rail */}
        {!isLoading && products.length > 0 && (
          <ProductCarousel products={products} minItems={5} />
        )}
      </div>
    </section>
  );
}
