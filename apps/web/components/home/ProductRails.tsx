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
  viewAllHref: string;
  showBrowseFilters?: boolean;
}

const BROWSE_FILTERS = [
  { label: '🔥 Trending', href: '/products?sort=popular' },
  { label: '⭐ Best Sellers', href: '/collections/best-sellers' },
  { label: '🆕 New Arrival', href: '/collections/new-arrivals' },
  { label: '🎁 Gifts', href: '/collections/gifts' },
  { label: '⚡ Deals', href: '/products?onSale=true' },
] as const;

function ViewAllLink({ href }: { href: string }) {
  return (
    <Button
      asChild
      variant="ghost"
      className="group font-semibold text-joy-700 hover:bg-transparent hover:text-joy-800"
    >
      <Link href={href}>
        View all
        <ArrowRight className="ml-1 h-4 w-4 transition-transform duration-200 ease-out group-hover:translate-x-1" />
      </Link>
    </Button>
  );
}

export function ProductRail({
  title,
  subtitle,
  products,
  viewAllHref,
  showBrowseFilters = false,
}: ProductRailProps) {
  if (!products.length) return null;

  return (
    <section className="container mx-auto px-4 py-16 md:py-24">
      <SectionHeader
        title={title}
        subtitle={subtitle}
        action={<ViewAllLink href={viewAllHref} />}
      >
        {showBrowseFilters ? (
          <nav aria-label="Browse shortcuts" className="flex flex-wrap items-center gap-2">
            {BROWSE_FILTERS.map((filter) => (
              <Link
                key={filter.href}
                href={filter.href}
                className={cn(
                  'inline-flex h-8 items-center rounded-full px-3 text-sm font-medium',
                  'text-muted-foreground transition-colors duration-200',
                  'hover:bg-black/[0.03] hover:text-foreground',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500/40',
                )}
              >
                {filter.label}
              </Link>
            ))}
          </nav>
        ) : null}
      </SectionHeader>
      <ProductCarousel products={products} />
    </section>
  );
}

export function FeaturedProducts({ products }: { products: ProductListItem[] }) {
  return (
    <ProductRail
      title="Featured Products"
      subtitle="Handpicked arrivals waiting on the platform"
      products={products}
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
        />
        <ProductCarousel products={products} />
      </div>
    </section>
  );
}
