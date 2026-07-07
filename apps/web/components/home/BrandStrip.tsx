import Link from 'next/link';
import Image from 'next/image';
import { SectionHeader } from '@repo/ui/patterns/section-header';
import { Button } from '@repo/ui/button';
import { ArrowRight } from 'lucide-react';
import type { Brand } from '@/lib/api-types';

export function BrandStrip({ brands }: { brands: Brand[] }) {
  if (!brands.length) return null;

  return (
    <section className="container mx-auto px-4 py-12">
      <SectionHeader
        title="Shop by Brand"
        subtitle="Trusted names parents love"
        action={
          <Button asChild variant="ghost">
            <Link href="/brands">
              View all <ArrowRight className="ml-1 h-4 w-4" />
            </Link>
          </Button>
        }
      />
      <div className="flex gap-4 overflow-x-auto pb-2 scrollbar-hide">
        {brands.map((brand) => (
          <Link
            key={brand.id}
            href={`/products?brand=${brand.slug}`}
            className="group flex h-24 min-w-[140px] shrink-0 items-center justify-center rounded-friendly border border-border/60 bg-surface-snow px-6 shadow-soft transition-all hover:-translate-y-0.5 hover:shadow-lift"
          >
            {brand.logoUrl ? (
              <Image
                src={brand.logoUrl}
                alt={brand.name}
                width={100}
                height={40}
                className="max-h-10 w-auto object-contain opacity-80 transition-opacity group-hover:opacity-100"
              />
            ) : (
              <span className="text-sm font-semibold text-muted-foreground group-hover:text-joy-700">
                {brand.name}
              </span>
            )}
          </Link>
        ))}
      </div>
    </section>
  );
}
