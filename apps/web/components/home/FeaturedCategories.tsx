import Link from 'next/link';
import Image from 'next/image';
import { CategoryCard } from '@repo/ui/patterns/category-card';
import { SectionHeader } from '@repo/ui/patterns/section-header';
import { Button } from '@repo/ui/button';
import { ArrowRight } from 'lucide-react';
import type { Category } from '@/lib/api-types';

export function FeaturedCategories({ categories }: { categories: Category[] }) {
  if (!categories.length) return null;

  return (
    <section className="container mx-auto px-4 py-12">
      <SectionHeader
        title="Explore Collections"
        subtitle="Curated starting points for every kind of play"
        action={
          <Button asChild variant="ghost">
            <Link href="/explore">
              Explore all <ArrowRight className="ml-1 h-4 w-4" />
            </Link>
          </Button>
        }
      />
      <div className="grid gap-4 grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
        {categories.map((cat) => (
          <CategoryCard
            key={cat.id}
            href={`/categories/${cat.slug}`}
            name={cat.name}
            imageUrl={cat.imageUrl}
            productCount={cat.productCount}
            renderLink={({ href, className, children }) => (
              <Link href={href} className={className}>
                {children}
              </Link>
            )}
            renderImage={({ src, alt, className }) => (
              <Image src={src} alt={alt} fill className={className} sizes="(max-width:768px) 50vw, 25vw" />
            )}
          />
        ))}
      </div>
    </section>
  );
}
