import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { catalogApi } from '@/lib/api';
import { CollectionLayout } from '@/components/collections/CollectionLayout';
import {
  resolveCollectionLanding,
} from '@/components/collections/collection-landing-data';
import { ProductGrid } from '@/components/products/ProductGrid';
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

export default async function CollectionPage({ params, searchParams }: CollectionPageProps) {
  const { slug } = await params;
  const sp = await searchParams;

  const filters: ProductFilter = {
    sort: (sp.sort as ProductFilter['sort']) ?? 'newest',
    limit: 24,
  };

  // Data is fetched here — OUTSIDE any Suspense boundary — so that notFound()
  // fires before the HTTP response begins streaming. If the fetch were inside a
  // Suspense-wrapped component the 200 status would already be committed before
  // the child resolves, making a true HTTP 404 impossible.
  const api = await fetchCollection(slug, filters);
  const landing = resolveCollectionLanding(slug, api);
  if (!landing) notFound();

  const products = api?.products ?? [];
  const breadcrumbLd = breadcrumbJsonLd([
    { name: 'Home', href: '/' },
    { name: 'Collections', href: '/collections' },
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
          <ProductGrid products={products} />
        ) : (
          <ProductGridPlaceholder />
        )}
      </CollectionLayout>
    </>
  );
}
