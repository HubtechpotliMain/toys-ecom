import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ShopContainer } from '@/components/layout/ShopContainer';
import { ProductListingLoadMore } from '@/components/products/ProductListingLoadMore';
import { Breadcrumbs } from '@/components/common/Breadcrumbs';
import { JsonLd } from '@/components/seo/JsonLd';
import { SectionHeader } from '@repo/ui/patterns/section-header';
import { catalogApi } from '@/lib/api';
import { ApiClientError } from '@/lib/api-client';
import { brandJsonLd } from '@/lib/json-ld';
import { brandMeta } from '@/lib/seo-engine';
import { followLegacyRedirect } from '@/lib/seo/legacy-redirect';
import { isOptimizableImageHost } from '@/lib/image-utils';

interface PageProps {
  params: Promise<{ slug: string }>;
}

export const revalidate = 60;

// ISR opt-in: a dynamic segment without generateStaticParams is rendered on
// every request and `revalidate` only caches the fetches. Generating on first
// visit lets the full-route cache and <Link> prefetch do their job.
export async function generateStaticParams(): Promise<Array<Record<string, string>>> {
  return [];
}
export const dynamicParams = true;

/** How many products `GET /brands/:slug` returns: the size of every later batch too. */
const BRAND_PAGE_SIZE = 20;

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  // notFound() outside try-catch so HTTP 404 fires before streaming begins.
  let brand;
  try {
    const res = await catalogApi.getBrand(slug);
    brand = res.data;
  } catch (err) {
    if (err instanceof ApiClientError && err.status === 404) {
      await followLegacyRedirect(`/brands/${slug}`);
      notFound();
    }
    // Transient upstream failure: throw so ISR keeps the last good page instead
    // of caching a noindex "not found" for a live brand.
    throw err;
  }
  if (!brand) notFound();
  return brandMeta({
    name: brand.name,
    slug: brand.slug.toLowerCase(),
    metaTitle: brand.metaTitle ?? null,
    metaDescription: brand.metaDescription ?? null,
    description: brand.description ?? null,
    logoUrl: brand.logoUrl ?? null,
    // A brand page with (almost) no products is noindex,follow until stocked —
    // 15 of 17 brand pages were empty and indexable in Sept 2026.
    productCount: brand.products?.length ?? 0,
  });
}

export default async function BrandDetailPage({ params }: PageProps) {
  const { slug } = await params;
  let brand;
  try {
    const res = await catalogApi.getBrand(slug);
    brand = res.data;
  } catch (err) {
    if (!(err instanceof ApiClientError && err.status === 404)) throw err;
    await followLegacyRedirect(`/brands/${slug}`);
    notFound();
  }
  if (!brand) notFound();

  const brandPath = `/brands/${brand.slug.toLowerCase()}`;
  const products = brand.products ?? [];

  // Categories this brand actually sells in — real, product-derived links.
  const categoryMap = new Map<string, { name: string; slug: string }>();
  for (const p of products) {
    if (p.category?.slug && !categoryMap.has(p.category.slug)) {
      categoryMap.set(p.category.slug, { name: p.category.name, slug: p.category.slug.toLowerCase() });
    }
  }
  const categories = [...categoryMap.values()];

  return (
    <>
      <JsonLd data={brandJsonLd({ ...brand, slug: brand.slug.toLowerCase() })} />
      <ShopContainer>
        <div className="py-4">
          <Breadcrumbs
            items={[{ label: 'Brands', href: '/brands' }, { label: brand.name }]}
            withJsonLd
            currentPath={brandPath}
          />
        </div>
        <div className="flex flex-col items-center gap-6 py-10 text-center md:flex-row md:text-left">
          {brand.logoUrl && (
            <div className="relative h-24 w-24 overflow-hidden rounded-friendly bg-surface-mist">
              <Image
                src={brand.logoUrl}
                alt={`${brand.name} logo`}
                fill
                className="object-contain p-2"
                unoptimized={!isOptimizableImageHost(brand.logoUrl)}
              />
            </div>
          )}
          <div>
            <h1 className="text-display-sm font-bold">{brand.name} Toys</h1>
            <p className="mt-2 max-w-xl text-muted-foreground">
              {brand.description ?? `Genuine ${brand.name} toys, quality-checked and delivered across India.`}
            </p>
          </div>
        </div>

        {categories.length > 0 ? (
          <nav aria-label={`${brand.name} categories`} className="mb-8 flex flex-wrap gap-2">
            {categories.map((c) => (
              <Link
                key={c.slug}
                href={`/categories/${c.slug}?brand=${encodeURIComponent(brand.slug.toLowerCase())}`}
                className="rounded-full border border-surface-ink/10 bg-surface-snow px-3 py-1.5 text-sm hover:bg-surface-mist"
              >
                {brand.name} {c.name.trim()}
              </Link>
            ))}
          </nav>
        ) : null}

        <SectionHeader title={`${brand.name} products`} />
        {products.length > 0 ? (
          // The first batch is server-rendered as before. With continuous
          // loading on, the rest of the brand's products follow on scroll
          // (the same query the API used for this batch, so the order holds).
          <ProductListingLoadMore
            initialProducts={products}
            page={1}
            limit={BRAND_PAGE_SIZE}
            total={brand.productCount ?? products.length}
            source={{ kind: 'products' }}
            filters={{ brand: brand.slug }}
            pathname={brandPath}
            searchParams={{}}
            paged={false}
            listId={`brand_${brand.slug.toLowerCase()}`}
          />
        ) : (
          <p className="text-muted-foreground">
            No {brand.name} products are listed yet.{' '}
            <Link href="/products" className="font-medium text-trust-700 hover:underline">
              Browse all toys
            </Link>{' '}
            or{' '}
            <Link href="/brands" className="font-medium text-trust-700 hover:underline">
              see other brands
            </Link>
            .
          </p>
        )}
      </ShopContainer>
    </>
  );
}
