'use client';

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { SectionHeader } from '@repo/ui/patterns/section-header';
import { Button } from '@repo/ui/button';
import { ArrowRight } from 'lucide-react';
import { ProductCard } from '@/components/products/ProductCard';
import { toProductCardProduct } from '@/lib/product-view/adapters';
import type { CardView } from '@repo/types';
import { cn } from '@/lib/utils';

type BrowseChipId = 'trending' | 'bestsellers' | 'new' | 'gifts' | 'deals';

interface ProductRailProps {
  title: string;
  subtitle?: string;
  products: CardView[];
  fillFrom?: CardView[][];
  viewAllHref: string;
  /** Visual rhythm — keep rails from looking identical */
  variant?: 'default' | 'editorial' | 'band';
}

const BROWSE_FILTERS: { id: BrowseChipId; label: string; href: string }[] = [
  { id: 'trending', label: 'Trending', href: '/products?sort=popular' },
  { id: 'bestsellers', label: 'Best Sellers', href: '/collections/best-sellers' },
  { id: 'new', label: 'New Arrival', href: '/collections/new-arrivals' },
  { id: 'gifts', label: 'Gifts', href: '/collections/gift-ideas' },
  { id: 'deals', label: 'Deals', href: '/products?onSale=true' },
];

function mergeUnique(...lists: CardView[][]): CardView[] {
  const seen = new Set<string>();
  const out: CardView[] = [];
  for (const list of lists) {
    for (const product of list ?? []) {
      if (!product?.id || !product.pricing) continue;
      if (seen.has(product.id)) continue;
      seen.add(product.id);
      out.push(product);
      if (out.length >= 10) return out;
    }
  }
  return out;
}

function ViewAllLink({ href, className }: { href: string; className?: string }) {
  return (
    <Button
      asChild
      variant="ghost"
      className={cn(
        'group shrink-0 px-0 text-sm font-semibold text-foreground hover:bg-transparent hover:text-foreground',
        className,
      )}
    >
      <Link href={href}>
        View all
        <ArrowRight className="ml-1 h-3.5 w-3.5 transition-transform duration-200 ease-out group-hover:translate-x-1" />
      </Link>
    </Button>
  );
}

/**
 * Static product grid for homepage merchandising sections.
 *
 * Desktop → 3 columns
 * Mobile  → 2 columns
 *
 * No horizontal scroll. No carousel. All products visible directly.
 * Respects the CMS-provided product count.
 */
function HomepageProductGrid({
  products,
  fillFrom,
}: {
  products: CardView[];
  fillFrom?: CardView[][];
}) {
  const items = useMemo(() => {
    if (!fillFrom?.length) return products;
    const seen = new Set<string>();
    const out: CardView[] = [];
    for (const list of [products, ...fillFrom]) {
      for (const product of list ?? []) {
        if (!product?.id || !product.pricing) continue;
        if (seen.has(product.id)) continue;
        seen.add(product.id);
        out.push(product);
      }
    }
    return out;
  }, [products, fillFrom]);

  if (!items.length) return null;

  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-3 md:grid-cols-3 lg:grid-cols-5 md:gap-4 lg:gap-5">
      {items.map((product) => (
        <ProductCard
          key={product.id}
          product={toProductCardProduct(product)}
          // These rails always render below the hero banner, which is the
          // actual LCP element and already carries the sole `priority`
          // image — up to 3 rails (Featured/Best Sellers/New Arrivals) each
          // marking 5 images priority previously meant as many as 15
          // preloaded images competing with the hero for network priority.
          showWishlist
          showBadge
          showQuickView
        />
      ))}
    </div>
  );
}

export function ProductRail({
  title,
  subtitle,
  products,
  fillFrom,
  viewAllHref,
  variant = 'default',
}: ProductRailProps) {
  if (!products.length && !(fillFrom?.some((list) => list.length))) return null;

  const inner = (
    <>
      <SectionHeader
        title={title}
        subtitle={subtitle}
        action={<ViewAllLink href={viewAllHref} />}
        className="mb-4"
      />
      <HomepageProductGrid products={products} fillFrom={fillFrom} />
    </>
  );

  if (variant === 'editorial') {
    /*
     * Editorial variant — "New Arrivals" style.
     *
     * Header layout (mobile-first):
     *
     *   JUST ARRIVED            ← eyebrow, 11px muted uppercase
     *   New Arrivals  View all →  ← title + action on same row
     *   Fresh from the arrival board…  ← subtitle below title
     *
     * View All sits beside the title (items-start so it anchors to
     * the first line even when the title wraps).
     */
    return (
      <section className="bg-surface-cream/60 py-8 md:py-12">
        <div className="mp-container">
          {/* Eyebrow label */}
          <p className="mp-section-eyebrow mb-1.5">Just arrived</p>

          {/* Title + View All row */}
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-section-title min-w-0 flex-1">
              {title}
            </h2>
            <ViewAllLink href={viewAllHref} className="self-start pt-0.5" />
          </div>

          {/* Subtitle */}
          {subtitle ? (
            <p className="mt-1.5 text-sm text-muted-foreground">{subtitle}</p>
          ) : null}

          {/* Product grid */}
          <div className="mt-5">
            <HomepageProductGrid products={products} fillFrom={fillFrom} />
          </div>
        </div>
      </section>
    );
  }

  if (variant === 'band') {
    return (
      <section className="bg-surface-mist/50 py-8 md:py-12">
        <div className="mp-container">{inner}</div>
      </section>
    );
  }

  return (
    <section className="mp-container py-8 md:py-12">
      {inner}
    </section>
  );
}

/**
 * Featured rail with in-place chip switching — does not navigate away.
 *
 * Mobile layout:
 *   Featured Products    View all →
 *   Handpicked arrivals…
 *
 *   [Trending] [Best Sellers] [New Arrival] →   (scrollable if needed)
 *
 *   [Product] [Product]
 *   [Product] [Product]
 */
export function FeaturedProducts({
  products,
  bestSellers = [],
  newArrivals = [],
  trending = [],
}: {
  products: CardView[];
  bestSellers?: CardView[];
  newArrivals?: CardView[];
  trending?: CardView[];
  fillFrom?: CardView[][];
}) {
  const catalogs = useMemo(() => {
    const all = mergeUnique(products, trending, bestSellers, newArrivals);
    const deals = all.filter((p) => {
      const compare = Number(p.pricing?.compareAtPrice);
      const price = Number(p.pricing?.sellingPrice);
      return Number.isFinite(compare) && Number.isFinite(price) && compare > price;
    });
    return {
      trending: mergeUnique(trending, products, bestSellers, newArrivals),
      bestsellers: mergeUnique(bestSellers, trending, products, newArrivals),
      new: mergeUnique(newArrivals, products, trending, bestSellers),
      gifts: mergeUnique(newArrivals, bestSellers, products, trending),
      deals: deals.length ? deals : mergeUnique(products, trending, bestSellers),
    } satisfies Record<BrowseChipId, CardView[]>;
  }, [products, bestSellers, newArrivals, trending]);

  const [active, setActive] = useState<BrowseChipId>('trending');
  const [visible, setVisible] = useState(true);
  const [pending, startTransition] = useTransition();
  const activeProducts = catalogs[active];
  const viewAllHref =
    BROWSE_FILTERS.find((f) => f.id === active)?.href ?? '/products?featured=true';

  if (!activeProducts.length && !products.length) return null;

  const switchChip = (id: BrowseChipId) => {
    if (id === active) return;
    setVisible(false);
    window.setTimeout(() => {
      startTransition(() => {
        setActive(id);
        setVisible(true);
      });
    }, 180);
  };

  return (
    <section className="mp-container overflow-hidden py-8 md:py-12">
      {/* Section header — title + View All on same row */}
      <SectionHeader
        title="Featured Products"
        subtitle="Handpicked arrivals waiting on the platform"
        action={<ViewAllLink href={viewAllHref} />}
        className="mb-0"
        rhythm="rail"
      />

      {/*
       * Filter chips — horizontally scrollable on mobile so they never wrap
       * into an ugly broken second row. Scroll is hidden (no scrollbar).
       * Only the chip row scrolls — not the section.
       */}
      <div className="mt-4 -mx-4 px-4 sm:mx-0 sm:px-0">
        <nav
          aria-label="Browse featured"
          className="flex items-center gap-2 overflow-x-auto scroll-smooth pb-1 mp-scroll-hidden"
          style={{ scrollbarWidth: 'none' }}
        >
          {BROWSE_FILTERS.map((filter) => {
            const isActive = filter.id === active;
            return (
              <button
                key={filter.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => switchChip(filter.id)}
                className={cn(
                  'inline-flex shrink-0 h-8 items-center rounded-lg px-3 text-xs font-medium sm:h-9 sm:px-3.5 sm:text-sm',
                  'transition-colors duration-200 ease-out',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500/50',
                  isActive
                    ? 'bg-primary text-primary-foreground shadow-soft'
                    : 'bg-black/[0.04] text-muted-foreground hover:bg-black/[0.06] hover:text-foreground',
                )}
              >
                {filter.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Product grid with fade transition on chip switch */}
      <div
        className={cn(
          'mt-4 transition-all duration-200 ease-out',
          visible && !pending ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0',
        )}
      >
        <HomepageProductGrid products={activeProducts} />
      </div>
    </section>
  );
}

export function BestSellersCarousel({ products }: { products: CardView[] }) {
  return (
    <ProductRail
      title="Best Sellers"
      subtitle="Loved by kids and parents alike"
      products={products}
      viewAllHref="/collections/best-sellers"
      variant="default"
    />
  );
}

export function NewArrivals({ products }: { products: CardView[] }) {
  return (
    <ProductRail
      title="New Arrivals"
      subtitle="Fresh from the arrival board — just landed at the station"
      products={products}
      viewAllHref="/collections/new-arrivals"
      variant="editorial"
    />
  );
}

/**
 * Trending — editorial discovery treatment on desktop.
 * Mobile: static 2-column grid, no horizontal scrolling.
 */
export function TrendingProducts({ products }: { products: CardView[] }) {
  if (!products.length) return null;

  const featured = products[0]!;
  const rest = products.slice(1, 5);

  return (
    <section className="bg-surface-mist/50 py-8 md:py-12">
      <div className="mp-container">
        <SectionHeader
          title="Trending Now"
          subtitle="What everyone is playing with"
          action={<ViewAllLink href="/products?sort=popular" />}
          className="mb-4"
        />

        {/* Desktop discovery grid */}
        <div className="hidden lg:grid lg:grid-cols-3 lg:gap-4">
          <div className="lg:col-span-2">
            <ProductCard
              product={toProductCardProduct(featured)}
              variant="boarding"
              showWishlist
              showBadge
              showQuickView
            />
          </div>
          <div className="grid grid-cols-1 gap-4">
            {rest.slice(0, 2).map((product) => (
              <ProductCard
                key={product.id}
                product={toProductCardProduct(product)}
                variant="boarding"
                showWishlist
                showBadge
              />
            ))}
          </div>
        </div>

        {/* Mobile/tablet: static 2-column grid */}
        <div className="grid grid-cols-2 gap-3 sm:gap-3 lg:hidden">
          {products.slice(0, 6).map((product) => (
            <ProductCard
              key={product.id}
              product={toProductCardProduct(product)}
              showWishlist
              showBadge
            />
          ))}
        </div>
      </div>
    </section>
  );
}
