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
import { absoluteUrl } from '@/lib/format';
import type { ProductFilter } from '@repo/types';

interface CategoryPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({ params }: CategoryPageProps): Promise<Metadata> {
  const { slug } = await params;
  try {
    const res = await catalogApi.getCategory(slug);
    const category = res.data;
    if (!category) return { title: 'Category Not Found' };
    const canonical = category.exploreCanonicalPath ?? `/categories/${slug}`;
    return {
      title: category.name,
      description: category.description ?? `Shop ${category.name} toys at Khilona Junction`,
      alternates: { canonical },
      openGraph: {
        title: category.name,
        description: category.description ?? undefined,
        url: absoluteUrl(`/categories/${slug}`),
      },
    };
  } catch {
    return { title: 'Category Not Found' };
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

  const res = await catalogApi.getCategory(slug, filters);
  const category = res.data;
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
      {category.products.length > 0 ? (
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
