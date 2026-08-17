'use client';

import Link from 'next/link';
import { Sparkles, ArrowRight } from 'lucide-react';
import { useRecommendations } from '@/hooks/use-recommendations';
import { ProductCard } from '@/components/products/ProductCard';
import { toProductCardProduct } from '@/lib/product-view/adapters';

/**
 * AI-powered product recommendations section.
 * Subtle AI branding — enhances the marketplace, doesn't dominate it.
 */
export function AiPicksSection() {
  const { data: recommendations, isLoading } = useRecommendations('ai_recommendations');
  const products = recommendations ?? [];

  if (!isLoading && !products.length) return null;

  return (
    <section className="py-8 md:py-12">
      <div className="mp-container">
        {/* Section header */}
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <Sparkles className="h-4 w-4 shrink-0 text-wonder-500" aria-hidden />
            <h2 className="text-section-title">AI Picks for You</h2>
          </div>
          <Link
            href="/products?featured=ai"
            className="shrink-0 self-start pt-0.5 inline-flex items-center gap-1 text-sm font-semibold text-foreground hover:opacity-70 transition-opacity"
          >
            View all
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <p className="mb-5 text-sm text-muted-foreground mt-1.5">
          Personalized recommendations based on your interests
        </p>

        {/* Loading skeleton */}
        {isLoading && (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 md:gap-4 lg:gap-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="animate-pulse flex flex-col gap-3">
                <div className="aspect-[4/5] rounded-xl bg-surface-mist" />
                <div className="space-y-2">
                  <div className="h-3 w-2/3 rounded bg-surface-mist" />
                  <div className="h-3 w-1/2 rounded bg-surface-mist" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Product grid */}
        {!isLoading && products.length > 0 && (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 md:gap-4 lg:gap-5">
            {products.slice(0, 6).map((product, i) => (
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
        )}
      </div>
    </section>
  );
}
