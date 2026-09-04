import { ShopContainer } from '@/components/layout/ShopContainer';
import type { Metadata } from 'next';
import { buildMetadata } from '@/lib/seo-engine';
import Link from 'next/link';
import Image from 'next/image';
import { catalogApi } from '@/lib/api';
import type { Collection } from '@/lib/api-types';
import { PageHeader } from '@/components/common/PageHeader';
import { EmptyState } from '@/components/common/EmptyState';
import { isOptimizableImageHost } from '@/lib/image-utils';

// The sitemap has always listed /collections, but until now there was no page.tsx
// for the exact segment — only /collections/[slug] — so the URL 404'd.
export const metadata: Metadata = buildMetadata(
  { pageType: 'page', title: 'Toy Collections – Best Sellers, New Arrivals & Gift Ideas', description: 'Curated toy collections at Khilona Junction: best sellers, new arrivals, gift ideas and budget picks for kids across India.', canonicalPath: '/collections' },
  { title: 'Toy Collections – Best Sellers, New Arrivals & Gift Ideas', description: 'Curated toy collections at Khilona Junction: best sellers, new arrivals, gift ideas and budget picks for kids across India.' },
);

export default async function CollectionsPage() {
  let collections: Collection[] = [];
  try {
    const res = await catalogApi.getCollections();
    collections = res.data ?? [];
  } catch {
    collections = [];
  }

  return (
    <ShopContainer>
      <PageHeader title="Collections" description="Curated toy collections for every occasion" />
      {collections.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {collections.map((collection) => (
            <Link
              key={collection.id}
              href={`/collections/${collection.slug}`}
              className="flex items-center gap-4 rounded-lg border p-4 transition-shadow hover:shadow-md"
            >
              {collection.imageUrl ? (
                <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-md">
                  <Image src={collection.imageUrl} alt={collection.name} fill className="object-cover" sizes="48px" unoptimized={!isOptimizableImageHost(collection.imageUrl)} />
                </div>
              ) : (
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted text-lg font-bold">
                  {collection.name.charAt(0)}
                </div>
              )}
              <div>
                <h3 className="font-semibold">{collection.name}</h3>
                {collection.description && (
                  <p className="text-sm text-muted-foreground line-clamp-1">{collection.description}</p>
                )}
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <EmptyState title="No collections available" />
      )}
    </ShopContainer>
  );
}
