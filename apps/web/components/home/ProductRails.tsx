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
  { id: 'gifts', label: 'Gifts', href: '/collections/gifts' },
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
      if (out.length >= 12) return out;
    }
  }
  return out;
}

function ViewAllLink({ href }: { href: string }) {
  return (
    <Button
      asChild
      variant="ghost"
      className="group font-semibold text-foreground hover:bg-transparent hover:text-foreground"
    >
      <Link href={href}>
        View all
        <ArrowRight className="ml-1 h-4 w-4 transition-transform duration-200 ease-out group-hover:translate-x-1.5" />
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
function HomepageProductGrid({ products, fillFrom }: { products: CardView[]; fillFrom?: CardView[][] }) {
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
    <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 md:gap-4 lg:gap-5">
      {items.map((product, i) => (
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
    return (
      <section className="bg-surface-cream/60 py-mp-16 md:py-mp-24">
        <div className="mp-container">
          <div className="mb-4 max-w-xl">
            <p className="text-mp-xs font-medium uppercase tracking-wider text-muted-foreground">Just arrived</p>
            <h2 className="mt-1 font-display text-xl font-bold tracking-tight md:text-2xl">{title}</h2>
            {subtitle ? <p className="mt-1 text-mp-md text-muted-foreground">{subtitle}</p> : null}
            <div className="mt-2">
              <ViewAllLink href={viewAllHref} />
            </div>
          </div>
          <HomepageProductGrid products={products} fillFrom={fillFrom} />
        </div>
      </section>
    );
  }

  if (variant === 'band') {
    return (
      <section className="bg-surface-mist/50 py-mp-16 md:py-mp-24">
        <div className="mp-container">{inner}</div>
      </section>
    );
  }

  return <section className="mp-container py-mp-16 md:py-mp-24">{inner}</section>;
}

/**
 * Featured rail with in-place chip switching — does not navigate away.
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
    <section className="mp-container py-mp-16 md:py-mp-24">
      <SectionHeader
        title="Featured Products"
        subtitle="Handpicked arrivals waiting on the platform"
        action={<ViewAllLink href={viewAllHref} />}
        rhythm="rail"
      >
        <nav aria-label="Browse featured" className="flex flex-wrap items-center gap-2">
          {BROWSE_FILTERS.map((filter) => {
            const isActive = filter.id === active;
            return (
              <button
                key={filter.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => switchChip(filter.id)}
                className={cn(
                  'inline-flex h-9 items-center rounded-lg px-3.5 text-sm font-medium',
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
      </SectionHeader>

      <div
        className={cn(
          'mt-7 transition-all duration-200 ease-out',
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
 * Trending gets an editorial "discovery" treatment instead of a plain
 * carousel — one large featured tile + a stacked column of smaller ones.
 * Desktop only (CSS Grid, no masonry library); mobile keeps a static 2-column
 * grid so the user can see all trending products without horizontal swiping.
 */
export function TrendingProducts({ products }: { products: CardView[] }) {
  if (!products.length) return null;

  const featured = products[0]!;
  const rest = products.slice(1, 5);

  return (
    <section className="bg-surface-mist/50 py-mp-16 md:py-mp-24">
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
            {/* No size="lg" — that caps the card at max-width:300px for
                carousel contexts. Here the card must fill its 2fr grid
                cell instead, so leave it at the unconstrained default size. */}
            <ProductCard
              product={toProductCardProduct(featured)}
              variant="boarding"
              priorityImage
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

        {/* Mobile/tablet: static 2-column grid — no horizontal scrolling */}
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:hidden">
          {products.slice(0, 6).map((product, i) => (
            <ProductCard
              key={product.id}
              product={toProductCardProduct(product)}
              priority={i < 2}
              showWishlist
              showBadge
            />
          ))}
        </div>
      </div>
    </section>
  );
}
