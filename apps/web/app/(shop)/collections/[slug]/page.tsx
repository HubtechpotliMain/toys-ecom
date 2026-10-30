import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { catalogApi } from '@/lib/api';
import { CollectionLayout } from '@/components/collections/CollectionLayout';
import {
  resolveCollectionLanding,
} from '@/components/collections/collection-landing-data';
import { EmptyState } from '@/components/common/EmptyState';
import { ProductGrid } from '@/components/products/ProductGrid';
import { SortDropdown } from '@/components/products/SortDropdown';
import { JsonLd } from '@/components/seo/JsonLd';
import { breadcrumbJsonLd, collectionJsonLd } from '@/lib/json-ld';
import { followLegacyRedirect } from '@/lib/seo/legacy-redirect';
import { collectionMeta, fallbackMeta } from '@/lib/seo-engine';
import type { ProductFilter } from '@repo/types';
import type { Collection } from '@/lib/api-types';

/** Sort values the collections API accepts (see catalog.repository productOrder). */
const ALLOWED_SORTS = new Set(['newest', 'popular', 'price_asc', 'price_desc', 'rating', 'discount']);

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

export default async function CollectionPage({ params, searchParams }: CollectionPageProps) {
  const { slug } = await params;
  const sp = await searchParams;

  const requestedSort = typeof sp.sort === 'string' ? sp.sort : undefined;
  const filters: ProductFilter = {
    // Only forward a sort the API actually understands; an unknown value used
    // to be passed straight through and silently widened the cache key.
    sort: (requestedSort && ALLOWED_SORTS.has(requestedSort)
      ? requestedSort
      : undefined) as ProductFilter['sort'],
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

  // Real headline saving, taken from the products on the page rather than from
  // a marketing field — a campaign can't advertise a discount no product has.
  // Only shown on promotion-shaped collections; every product card already
  // carries its own badge, so repeating it on, say, Best Sellers adds nothing.
  const isPromotion =
    api?.collectionType === 'campaign' ||
    Boolean((api?.rules as { minDiscountPercent?: unknown } | undefined)?.minDiscountPercent);
  const maxDiscountPercent = isPromotion
    ? products.reduce((best, p) => Math.max(best, p.pricing?.discountPercent ?? 0), 0) || null
    : null;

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
      <CollectionLayout
        content={landing}
        maxDiscountPercent={maxDiscountPercent}
        // A sort control only means something when there is more than one row
        // to reorder, and it must not appear above an empty state.
        toolbar={
          products.length > 1 ? (
            <>
              <p className="text-sm text-surface-ink-muted">
                {products.length} {products.length === 1 ? 'product' : 'products'}
              </p>
              <SortDropdown />
            </>
          ) : undefined
        }
      >
        {products.length > 0 ? (
          <ProductGrid products={products} />
        ) : (
          // The fetch has already resolved by this point, so this is an empty
          // result, not a pending one — a skeleton here would be a permanent
          // fake-loading state. (It previously rendered eight dashed boxes and
          // "Products for this journey will appear here.")
          <EmptyState
            title="No products in this collection yet"
            description="We're still filling this one up. Browse the full catalogue in the meantime."
            actionLabel="Shop all toys"
            actionHref="/products"
          />
        )}
      </CollectionLayout>
    </>
  );
}
