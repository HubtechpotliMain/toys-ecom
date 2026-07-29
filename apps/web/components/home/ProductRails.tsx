'use client';

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { SectionHeader } from '@repo/ui/patterns/section-header';
import { Button } from '@repo/ui/button';
import { ArrowRight } from 'lucide-react';
import { ProductCarousel } from '@/components/products/ProductCarousel';
import type { ProductListItem } from '@repo/types';
import { cn } from '@/lib/utils';

type BrowseChipId = 'trending' | 'bestsellers' | 'new' | 'gifts' | 'deals';

interface ProductRailProps {
  title: string;
  subtitle?: string;
  products: ProductListItem[];
  fillFrom?: ProductListItem[][];
  viewAllHref: string;
  showBrowseFilters?: boolean;
}

const BROWSE_FILTERS: { id: BrowseChipId; label: string; emoji: string; href: string }[] = [
  { id: 'trending', label: 'Trending', emoji: '🔥', href: '/products?sort=popular' },
  { id: 'bestsellers', label: 'Best Sellers', emoji: '⭐', href: '/collections/best-sellers' },
  { id: 'new', label: 'New Arrival', emoji: '🆕', href: '/collections/new-arrivals' },
  { id: 'gifts', label: 'Gifts', emoji: '🎁', href: '/collections/gifts' },
  { id: 'deals', label: 'Deals', emoji: '⚡', href: '/products?onSale=true' },
];

function mergeUnique(...lists: ProductListItem[][]): ProductListItem[] {
  const seen = new Set<string>();
  const out: ProductListItem[] = [];
  for (const list of lists) {
    for (const product of list) {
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
      className="group font-semibold text-joy-700 hover:bg-transparent hover:text-[#ff7a00]"
    >
      <Link href={href}>
        View all
        <ArrowRight className="ml-1 h-4 w-4 transition-transform duration-200 ease-out group-hover:translate-x-1.5" />
      </Link>
    </Button>
  );
}

export function ProductRail({
  title,
  subtitle,
  products,
  fillFrom,
  viewAllHref,
}: ProductRailProps) {
  if (!products.length && !(fillFrom?.some((list) => list.length))) return null;

  return (
    <section className="container mx-auto px-4 py-16 md:py-24">
      <SectionHeader
        title={title}
        subtitle={subtitle}
        action={<ViewAllLink href={viewAllHref} />}
        className="mb-6"
      />
      <ProductCarousel products={products} fillFrom={fillFrom} />
    </section>
  );
}

/**
 * Featured rail with in-place chip switching (fade + slide) — does not navigate away.
 * Pads sparse featured lists from sibling catalogs so desktop can show 4 + peek.
 */
export function FeaturedProducts({
  products,
  bestSellers = [],
  newArrivals = [],
  trending = [],
}: {
  products: ProductListItem[];
  bestSellers?: ProductListItem[];
  newArrivals?: ProductListItem[];
  trending?: ProductListItem[];
  /** @deprecated use named catalog props */
  fillFrom?: ProductListItem[][];
}) {
  const catalogs = useMemo(() => {
    const all = mergeUnique(products, trending, bestSellers, newArrivals);
    const deals = all.filter((p) => {
      const compare = Number(p.compareAtPrice);
      const price = Number(p.basePrice);
      return Number.isFinite(compare) && compare > price;
    });
    return {
      trending: mergeUnique(trending, products, bestSellers, newArrivals),
      bestsellers: mergeUnique(bestSellers, trending, products, newArrivals),
      new: mergeUnique(newArrivals, products, trending, bestSellers),
      gifts: mergeUnique(newArrivals, bestSellers, products, trending),
      deals: deals.length ? deals : mergeUnique(products, trending, bestSellers),
    } satisfies Record<BrowseChipId, ProductListItem[]>;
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
    <section className="container mx-auto px-4 py-16 md:py-24">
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
                  'inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-sm font-medium',
                  'border border-transparent transition-all duration-200 ease-out',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff7a00]/40',
                  isActive
                    ? 'bg-[#ff7a00] text-white shadow-sm'
                    : 'bg-black/[0.04] text-muted-foreground hover:-translate-y-px hover:bg-black/[0.06] hover:text-foreground',
                )}
              >
                <span aria-hidden>{filter.emoji}</span>
                {filter.label}
              </button>
            );
          })}
        </nav>
      </SectionHeader>

      <div
        className={cn(
          'mt-7 transition-all duration-200 ease-out',
          visible && !pending
            ? 'translate-y-0 opacity-100'
            : 'translate-y-2 opacity-0',
        )}
      >
        <ProductCarousel products={activeProducts} minItems={8} />
      </div>
    </section>
  );
}

export function BestSellersCarousel({ products }: { products: ProductListItem[] }) {
  return (
    <ProductRail
      title="Best Sellers"
      subtitle="Loved by kids and parents alike"
      products={products}
      viewAllHref="/collections/best-sellers"
    />
  );
}

export function NewArrivals({ products }: { products: ProductListItem[] }) {
  return (
    <ProductRail
      title="New Arrivals"
      subtitle="Fresh from the arrival board — just landed at the station"
      products={products}
      viewAllHref="/collections/new-arrivals"
    />
  );
}

export function TrendingProducts({ products }: { products: ProductListItem[] }) {
  if (!products.length) return null;

  return (
    <section className="bg-surface-mist/30 py-16 md:py-24">
      <div className="container mx-auto px-4">
        <SectionHeader
          title="Trending Now"
          subtitle="What everyone is playing with"
          action={<ViewAllLink href="/products?sort=popular" />}
          className="mb-6"
        />
        <ProductCarousel products={products} />
      </div>
    </section>
  );
}
