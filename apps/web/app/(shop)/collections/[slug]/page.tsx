import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { catalogApi } from '@/lib/api';
import { CollectionLayout } from '@/components/collections/CollectionLayout';
import {
  resolveCollectionLanding,
} from '@/components/collections/collection-landing-data';
import { ProductGrid } from '@/components/products/ProductGrid';
import { JsonLd } from '@/components/seo/JsonLd';
import { breadcrumbJsonLd, collectionJsonLd } from '@/lib/json-ld';
import { followLegacyRedirect } from '@/lib/seo/legacy-redirect';
import { collectionMeta, fallbackMeta } from '@/lib/seo-engine';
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
  const api = await fetchCollection(slug, { limit: 12 });
  const landing = resolveCollectionLanding(slug, api);

  // Route through the shared seo-engine (as lib/seo-engine.ts's own header
  // comment requires) instead of a hand-rolled object — the hand-rolled
  // version never set og:image/twitter, so every collection page rendered
  // a blank social-share card. buildMetadata() falls back to a real default
  // OG image when no collection-specific one is available.
  if (!landing) return fallbackMeta('Collection Not Found');

  return collectionMeta({
    name: landing.title,
    slug,
    description: landing.description,
    imageUrl: api?.imageUrl,
    // Half the collections were empty and indexable in Sept 2026; a thin
    // collection is noindex,follow until it holds products.
    productCount: api?.products?.length ?? 0,
  });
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
  if (!landing) {
    await followLegacyRedirect(`/collections/${slug}`);
    notFound();
  }

  const products = api?.products ?? [];
  const breadcrumbLd = breadcrumbJsonLd([
    { name: 'Home', href: '/' },
    { name: 'Collections', href: '/collections' },
    { name: landing.title, href: `/collections/${slug.toLowerCase()}` },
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
