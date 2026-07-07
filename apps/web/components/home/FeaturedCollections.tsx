import Link from 'next/link';
import Image from 'next/image';
import { CollectionCard } from '@repo/ui/patterns/collection-card';
import { SectionHeader } from '@repo/ui/patterns/section-header';
import { Button } from '@repo/ui/button';
import { ArrowRight } from 'lucide-react';
import type { Collection } from '@/lib/api-types';

export function FeaturedCollections({ collections }: { collections: Collection[] }) {
  if (!collections.length) return null;

  return (
    <section className="container mx-auto px-4 py-12">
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
            renderLink={({ href, className, children }) => (
              <Link href={href} className={className}>
                {children}
              </Link>
            )}
            renderImage={({ src, alt, className }) => (
              <Image src={src} alt={alt} fill className={className} sizes="(max-width:768px) 100vw, 33vw" />
            )}
          />
        ))}
      </div>
    </section>
  );
}
