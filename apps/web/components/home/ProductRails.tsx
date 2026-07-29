'use client';

import Link from 'next/link';
import { SectionHeader } from '@repo/ui/patterns/section-header';
import { Button } from '@repo/ui/button';
import { ArrowRight } from 'lucide-react';
import { ProductCarousel } from '@/components/products/ProductCarousel';
import type { ProductListItem } from '@repo/types';

interface ProductRailProps {
  title: string;
  subtitle?: string;
  products: ProductListItem[];
  viewAllHref: string;
}

export function ProductRail({ title, subtitle, products, viewAllHref }: ProductRailProps) {
  if (!products.length) return null;

  return (
    <section className="container mx-auto px-4 py-16 md:py-24">
      <SectionHeader
        title={title}
        subtitle={subtitle}
        action={
          <Button asChild variant="ghost" className="text-joy-700 hover:text-joy-800">
            <Link href={viewAllHref}>
              View all <ArrowRight className="ml-1 h-4 w-4" />
            </Link>
          </Button>
        }
      />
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
          action={
            <Button asChild variant="ghost">
              <Link href="/products?sort=popular">
                View all <ArrowRight className="ml-1 h-4 w-4" />
              </Link>
            </Button>
          }
        />
        <ProductCarousel products={products} />
      </div>
    </section>
  );
}
