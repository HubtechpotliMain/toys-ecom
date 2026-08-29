import type { Metadata } from 'next';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { ShopContainer } from '@/components/layout/ShopContainer';
import { ProductGrid } from '@/components/products/ProductGrid';
import { Breadcrumbs } from '@/components/common/Breadcrumbs';
import { JsonLd } from '@/components/seo/JsonLd';
import { SectionHeader } from '@repo/ui/patterns/section-header';
import { catalogApi } from '@/lib/api';
import { ApiClientError } from '@/lib/api-client';
import { brandJsonLd, breadcrumbJsonLd, graphJsonLd } from '@/lib/json-ld';
import { brandMeta, fallbackMeta } from '@/lib/seo-engine';
import { isOptimizableImageHost } from '@/lib/image-utils';

interface PageProps {
  params: Promise<{ slug: string }>;
}

export const revalidate = 60;

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  // notFound() outside try-catch so HTTP 404 fires before streaming begins.
  let brand;
  try {
    const res = await catalogApi.getBrand(slug);
    brand = res.data;
  } catch (err) {
    if (err instanceof ApiClientError && err.status === 404) notFound();
    return fallbackMeta('Brand Not Found');
  }
  if (!brand) notFound();
  return brandMeta({
    name: brand.name,
    slug: brand.slug,
    metaTitle: brand.metaTitle ?? null,
    metaDescription: brand.metaDescription ?? null,
    description: brand.description ?? null,
    logoUrl: brand.logoUrl ?? null,
  });
}

export default async function BrandDetailPage({ params }: PageProps) {
  const { slug } = await params;
  let brand;
  try {
    const res = await catalogApi.getBrand(slug);
    brand = res.data;
  } catch {
    notFound();
  }
  if (!brand) notFound();

  const breadcrumbLd = breadcrumbJsonLd([
    { name: 'Brands', href: '/brands' },
    { name: brand.name, href: `/brands/${brand.slug}` },
  ]);

  return (
    <>
      <JsonLd data={graphJsonLd([brandJsonLd(brand), breadcrumbLd])} />
      <ShopContainer>
        <div className="py-4">
          <Breadcrumbs items={[{ label: 'Brands', href: '/brands' }, { label: brand.name }]} />
        </div>
        <div className="flex flex-col items-center gap-6 py-10 text-center md:flex-row md:text-left">
          {brand.logoUrl && (
            <div className="relative h-24 w-24 overflow-hidden rounded-friendly bg-surface-mist">
              <Image src={brand.logoUrl} alt={brand.name} fill className="object-contain p-2" unoptimized={!isOptimizableImageHost(brand.logoUrl)} />
            </div>
          )}
          <div>
            <h1 className="text-display-sm font-bold">{brand.name}</h1>
            <p className="mt-2 max-w-xl text-muted-foreground">
              {brand.description ?? `Discover premium ${brand.name} toys curated for Indian families.`}
            </p>
          </div>
        </div>
        <SectionHeader title={`${brand.name} products`} />
        {brand.products.length > 0 ? (
          <ProductGrid products={brand.products} />
        ) : (
          <p className="text-muted-foreground">No products available for this brand yet.</p>
        )}
      </ShopContainer>
    </>
  );
}
