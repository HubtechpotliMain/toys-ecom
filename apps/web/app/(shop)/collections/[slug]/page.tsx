import { ShopContainer } from '@/components/layout/ShopContainer';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { catalogApi } from '@/lib/api';
import { Breadcrumbs } from '@/components/common/Breadcrumbs';
import { PageHeader } from '@/components/common/PageHeader';
import { ProductGrid } from '@/components/products/ProductGrid';
import { ProductFilters } from '@/components/products/ProductFilters';
import { ProductGridSkeleton } from '@/components/common/LoadingSkeleton';
import { absoluteUrl } from '@/lib/format';
import { collectionJsonLd } from '@/lib/json-ld';
import type { ProductFilter } from '@repo/types';

interface CollectionPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({ params }: CollectionPageProps): Promise<Metadata> {
  const { slug } = await params;
  try {
    const res = await catalogApi.getCollection(slug);
    const collection = res.data;
    if (!collection) return { title: 'Collection Not Found' };
    return {
      title: collection.name,
      description: collection.description ?? `Shop the ${collection.name} collection`,
      openGraph: {
        title: collection.name,
        url: absoluteUrl(`/collections/${slug}`),
      },
    };
  } catch {
    return { title: 'Collection Not Found' };
  }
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

  const res = await catalogApi.getCollection(slug, filters);
  const collection = res.data;
  if (!collection) notFound();

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            collectionJsonLd({
              name: collection.name,
              slug: collection.slug,
              description: collection.description,
              products: collection.products,
            }),
          ),
        }}
      />
      <ShopContainer>
      <Breadcrumbs items={[{ label: 'Collections', href: '/products' }, { label: collection.name }]} />
      <PageHeader title={collection.name} description={collection.description ?? undefined} />
      <div className="mb-6">
        <ProductFilters />
      </div>
      {collection.products && collection.products.length > 0 ? (
        <ProductGrid products={collection.products} />
      ) : (
        <p className="py-12 text-center text-muted-foreground">No products in this collection.</p>
      )}
      </ShopContainer>
    </>
  );
}

export default async function CollectionPage({ params, searchParams }: CollectionPageProps) {
  const { slug } = await params;
  const sp = await searchParams;

  return (
    <Suspense fallback={<ProductGridSkeleton />}>
      <CollectionContent slug={slug} searchParams={sp} />
    </Suspense>
  );
}
