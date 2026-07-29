'use client';

import Link from 'next/link';
import { SectionHeader } from '@repo/ui/patterns/section-header';
import { Button } from '@repo/ui/button';
import { ArrowRight } from 'lucide-react';
import { ProductCarousel } from '@/components/products/ProductCarousel';
import type { ProductListItem } from '@repo/types';
import { cn } from '@/lib/utils';

interface ProductRailProps {
  title: string;
  subtitle?: string;
  products: ProductListItem[];
  fillFrom?: ProductListItem[][];
  viewAllHref: string;
  showBrowseFilters?: boolean;
}

const BROWSE_FILTERS = [
  { id: 'trending', label: 'Trending', href: '/products?sort=popular', emoji: '🔥' },
  { id: 'bestsellers', label: 'Best Sellers', href: '/collections/best-sellers', emoji: '⭐' },
  { id: 'new', label: 'New Arrival', href: '/collections/new-arrivals', emoji: '🆕' },
  { id: 'gifts', label: 'Gifts', href: '/collections/gifts', emoji: '🎁' },
  { id: 'deals', label: 'Deals', href: '/products?onSale=true', emoji: '⚡' },
] as const;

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

function BrowseFilterChips({ defaultActive = 'trending' }: { defaultActive?: string }) {
  return (
    <nav aria-label="Browse shortcuts" className="flex flex-wrap items-center gap-2">
      {BROWSE_FILTERS.map((filter) => {
        const active = filter.id === defaultActive;

        return (
          <Link
            key={filter.id}
            href={filter.href}
            className={cn(
              'inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium',
              'border border-transparent transition-all duration-200 ease-out',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff7a00]/40',
              active
                ? 'bg-[#ff7a00] text-white shadow-sm'
                : 'bg-black/[0.04] text-muted-foreground hover:-translate-y-px hover:bg-black/[0.06] hover:text-foreground',
            )}
          >
            <span aria-hidden>{filter.emoji}</span>
            {filter.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function ProductRail({
  title,
  subtitle,
  products,
  fillFrom,
  viewAllHref,
  showBrowseFilters = false,
}: ProductRailProps) {
  if (!products.length && !(fillFrom?.some((list) => list.length))) return null;

  return (
    <section className="container mx-auto px-4 py-16 md:py-24">
      <SectionHeader
        title={title}
        subtitle={subtitle}
        action={<ViewAllLink href={viewAllHref} />}
        className="mb-6"
      >
        {showBrowseFilters ? <BrowseFilterChips /> : null}
      </SectionHeader>
      <div className={showBrowseFilters ? 'mt-6' : undefined}>
        <ProductCarousel products={products} fillFrom={fillFrom} />
      </div>
    </section>
  );
}

export function FeaturedProducts({
  products,
  fillFrom = [],
}: {
  products: ProductListItem[];
  fillFrom?: ProductListItem[][];
}) {
  return (
    <ProductRail
      title="Featured Products"
      subtitle="Handpicked arrivals waiting on the platform"
      products={products}
      fillFrom={fillFrom}
      viewAllHref="/products?featured=true"
      showBrowseFilters
    />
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
