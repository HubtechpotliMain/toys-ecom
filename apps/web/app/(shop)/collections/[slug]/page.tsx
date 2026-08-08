import { Suspense } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { catalogApi } from '@/lib/api';
import { CollectionLayout } from '@/components/collections/CollectionLayout';
import { CollectionLandingSkeleton } from '@/components/collections/CollectionLandingSkeleton';
import {
  resolveCollectionLanding,
} from '@/components/collections/collection-landing-data';
import { ProductGrid } from '@/components/products/ProductGrid';
import { ProductGridSkeleton } from '@/components/products/card/ProductCardSkeleton';
import { JsonLd } from '@/components/seo/JsonLd';
import { absoluteUrl } from '@/lib/format';
import { breadcrumbJsonLd, collectionJsonLd } from '@/lib/json-ld';
import type { ProductFilter } from '@repo/types';
import type { Collection } from '@/lib/api-types';

interface CollectionPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

async function fetchCollection(
  slug: string,
  filters: ProductFilter,
): Promise<Collection | null> {
  try {
    const res = await catalogApi.getCollection(slug, filters);
    return res.data ?? null;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: CollectionPageProps): Promise<Metadata> {
  const { slug } = await params;
  const api = await fetchCollection(slug, { limit: 1 });
  const landing = resolveCollectionLanding(slug, api);

  if (!landing) return { title: 'Collection Not Found' };

  return {
    title: landing.title,
    description: landing.description,
    openGraph: {
      title: landing.title,
      description: landing.description,
      url: absoluteUrl(`/collections/${slug}`),
    },
    alternates: { canonical: `/collections/${slug}` },
  };
}

function ProductGridPlaceholder() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div
            key={i}
            className="aspect-square rounded-friendly border border-dashed border-border/50 bg-surface-mist/40"
            aria-hidden
          />
        ))}
      </div>
      <p className="text-center text-sm text-surface-ink-muted">
        Products for this journey will appear here.
      </p>
    </div>
  );
}

async function CollectionContent({
  slug,
  searchParams,
}: {
  slug: string;
  searchParams: Record<string, string | string[] | undefined>;
}) {
  const filters: ProductFilter = {
    sort: (searchParams.sort as ProductFilter['sort']) ?? 'newest',
    limit: 24,
  };

  const api = await fetchCollection(slug, filters);
  const landing = resolveCollectionLanding(slug, api);

  if (!landing) notFound();

  const products = api?.products ?? [];
  const breadcrumbLd = breadcrumbJsonLd([
    { name: 'Home', href: '/' },
    { name: 'Collections', href: '/products' },
    { name: landing.title, href: `/collections/${slug}` },
  ]);

  return (
    <>
      <JsonLd data={breadcrumbLd} />
      <JsonLd
        data={collectionJsonLd({
          name: landing.title,
          slug: landing.slug,
          description: landing.description,
          products: api?.products,
        })}
      />

      <CollectionLayout content={landing}>
        {products.length > 0 ? (
          <Suspense fallback={<ProductGridSkeleton />}>
            <ProductGrid products={products} />
          </Suspense>
        ) : (
          <ProductGridPlaceholder />
        )}
      </CollectionLayout>
    </>
  );
}

export default async function CollectionPage({ params, searchParams }: CollectionPageProps) {
  const { slug } = await params;
  const sp = await searchParams;

  return (
    <Suspense fallback={<CollectionLandingSkeleton />}>
      <CollectionContent slug={slug} searchParams={sp} />
    </Suspense>
  );
}
