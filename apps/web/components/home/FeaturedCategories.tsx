import Link from 'next/link';
import { CategoryCard } from '@/components/cards/CategoryCard';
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
          />
        ))}
      </div>
    </section>
  );
}
