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
import { ProductGridSkeleton } from '@/components/common/LoadingSkeleton';
import { JsonLd } from '@/components/seo/JsonLd';
import { categoryJsonLd } from '@/lib/json-ld';
import type { ProductFilter } from '@repo/types';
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

async function CategoryProducts({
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

  let category: Awaited<ReturnType<typeof catalogApi.getCategory>>['data'];
  try {
    const res = await catalogApi.getCategory(slug, filters);
    category = res.data;
  } catch {
    notFound();
  }
  if (!category) notFound();

  return (
    <ShopContainer>
      <JsonLd data={categoryJsonLd(category)} />
      <Breadcrumbs items={[{ label: 'Categories', href: '/categories' }, { label: category.name }]} />
      {category.exploreCanonicalPath && (
        <p className="mb-4 text-sm text-muted-foreground">
          Curated experience:{' '}
          <Link href={category.exploreCanonicalPath} className="font-medium text-trust-700 hover:underline">
            Explore {category.name} →
          </Link>
        </p>
      )}
      <PageHeader title={category.name} description={category.description ?? undefined} />
      <div className="mb-6">
        <ProductFilters />
      </div>
      {(category.products?.length ?? 0) > 0 ? (
        <ProductGrid products={category.products} />
      ) : (
        <p className="text-center text-muted-foreground py-12">No products in this category yet.</p>
      )}
    </ShopContainer>
  );
}

export default async function CategoryPage({ params, searchParams }: CategoryPageProps) {
  const { slug } = await params;
  const sp = await searchParams;

  return (
    <Suspense fallback={<ProductGridSkeleton />}>
      <CategoryProducts slug={slug} searchParams={sp} />
    </Suspense>
  );
}
