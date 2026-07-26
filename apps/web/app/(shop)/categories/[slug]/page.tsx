import { Suspense } from 'react';
import { ShopContainer } from '@/components/layout/ShopContainer';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { catalogApi } from '@/lib/api';
import { Breadcrumbs } from '@/components/common/Breadcrumbs';
import { PageHeader } from '@/components/common/PageHeader';
import { ProductGrid } from '@/components/products/ProductGrid';
import { ProductFilters } from '@/components/products/ProductFilters';
import { JsonLd } from '@/components/seo/JsonLd';
import { categoryJsonLd } from '@/lib/json-ld';
import type { ProductFilter, ProductListItem } from '@repo/types';
import type { CategoryDetail } from '@/lib/api-types';
import { categoryMeta, fallbackMeta } from '@/lib/seo-engine';

interface CategoryPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({ params }: CategoryPageProps): Promise<Metadata> {
  const { slug } = await params;
  try {
    const res = await catalogApi.getCategory(slug);
    const category = res.data;
    if (!category) return fallbackMeta('Category Not Found');
    return categoryMeta({
      name: category.name,
      slug: category.slug,
      metaTitle: category.metaTitle ?? null,
      metaDescription: category.metaDescription ?? null,
      description: category.description ?? null,
      imageUrl: category.imageUrl ?? null,
      exploreCanonicalPath: category.exploreCanonicalPath ?? null,
    });
  } catch {
    return fallbackMeta('Category Not Found');
  }
}

function parseSort(raw: string | string[] | undefined): ProductFilter['sort'] {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (value === 'popular' || value === 'price_asc' || value === 'price_desc' || value === 'newest') {
    return value;
  }
  return 'newest';
}

async function loadCategory(
  slug: string,
  searchParams: Record<string, string | string[] | undefined>,
): Promise<CategoryDetail> {
  // Only send fields the API CategoryProductsQueryDto allows (sort/page/limit).
  const filters: Pick<ProductFilter, 'sort' | 'limit'> = {
    sort: parseSort(searchParams.sort),
    limit: 24,
  };

  try {
    const res = await catalogApi.getCategory(slug, filters);
    if (!res.data) notFound();
    return res.data;
  } catch {
    notFound();
  }
}

export default async function CategoryPage({ params, searchParams }: CategoryPageProps) {
  const { slug } = await params;
  const sp = await searchParams;

  // Fetch outside Suspense — calling notFound() inside a Suspense boundary
  // can surface as "Application error" digests in production.
  const category = await loadCategory(slug, sp);
  const products: ProductListItem[] = Array.isArray(category.products) ? category.products : [];

  let jsonLd: Record<string, unknown> | null = null;
  try {
    jsonLd = categoryJsonLd({
      name: category.name,
      slug: category.slug,
      description: category.description ?? null,
      imageUrl: category.imageUrl ?? null,
      products,
    }) as Record<string, unknown>;
  } catch {
    jsonLd = null;
  }

  return (
    <ShopContainer>
      {jsonLd ? <JsonLd data={jsonLd} /> : null}
      <Breadcrumbs items={[{ label: 'Categories', href: '/categories' }, { label: category.name }]} />
      {category.exploreCanonicalPath ? (
        <p className="mb-4 text-sm text-muted-foreground">
          Curated experience:{' '}
          <Link href={category.exploreCanonicalPath} className="font-medium text-trust-700 hover:underline">
            Explore {category.name} →
          </Link>
        </p>
      ) : null}
      <PageHeader title={category.name} description={category.description ?? undefined} />
      <div className="mb-6">
        <Suspense fallback={null}>
          <ProductFilters />
        </Suspense>
      </div>
      {products.length > 0 ? (
        <ProductGrid products={products} />
      ) : (
        <p className="py-12 text-center text-muted-foreground">No products in this category yet.</p>
      )}
    </ShopContainer>
  );
}
