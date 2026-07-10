import Link from 'next/link';
import { CollectionCard } from '@/components/cards/CollectionCard';
import { SectionHeader } from '@repo/ui/patterns/section-header';
import { Button } from '@repo/ui/button';
import { ArrowRight } from 'lucide-react';
import type { Collection } from '@/lib/api-types';

export function FeaturedCollections({ collections }: { collections: Collection[] }) {
  if (!collections.length) return null;

  return (
    <section className="container mx-auto px-4 py-16 md:py-24">
      <SectionHeader
        title="Featured Collections"
        subtitle="Hand-picked for birthdays, festivals, and everyday delight"
        action={
          <Button asChild variant="ghost">
            <Link href="/collections/best-sellers">
              View all <ArrowRight className="ml-1 h-4 w-4" />
            </Link>
          </Button>
        }
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {collections.map((col) => (
          <CollectionCard
            key={col.id}
            href={`/collections/${col.slug}`}
            name={col.name}
            description={col.description}
            imageUrl={col.imageUrl}
          />
        ))}
      </div>
    </section>
  );
}
