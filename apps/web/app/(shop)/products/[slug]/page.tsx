import { ShopContainer } from '@/components/layout/ShopContainer';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { catalogApi } from '@/lib/api';
import { Breadcrumbs } from '@/components/common/Breadcrumbs';
import { ProductPageLayout } from '@/components/products/pdp';
import { RecentlyViewedTracker } from '@/components/search/RecentlyViewedTracker';
import { JsonLd } from '@/components/seo/JsonLd';
import { productJsonLd, breadcrumbJsonLd, faqJsonLd } from '@/lib/json-ld';
import { getAccessToken, ensureGuestId } from '@/lib/auth-server';
import { productMeta, fallbackMeta } from '@/lib/seo-engine';
import type { ProductPagePayload } from '@repo/types';

export const revalidate = 60;

interface ProductPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  try {
    const guestId = await ensureGuestId();
    const token = await getAccessToken();
    const res = await catalogApi.getProduct(slug, token, guestId);
    const product = res.data;
    if (!product) return fallbackMeta('Product Not Found');
    return productMeta({
      name: product.name,
      slug: product.slug,
      metaTitle: product.metaTitle,
      metaDescription: product.metaDescription,
      canonicalUrl: product.canonicalUrl,
      ogImageUrl: product.ogImageUrl ?? product.imageUrl ?? product.images[0]?.url,
      shortDescription: product.shortDescription,
      description: product.description,
      brand: product.brand,
      basePrice: product.basePrice,
      ageMin: product.ageMin,
      ageMax: product.ageMax,
    });
  } catch {
    return fallbackMeta('Product Not Found');
  }
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { slug } = await params;
  const guestId = await ensureGuestId();
  const token = await getAccessToken();

  let product: ProductPagePayload | undefined;
  try {
    const res = await catalogApi.getProduct(slug, token, guestId);
    product = res.data ?? undefined;
  } catch {
    notFound();
  }

  if (!product) notFound();

  const breadcrumbItems = [
    { label: 'Home', href: '/' },
    { label: 'Categories', href: '/categories' },
    ...(product.category?.slug
      ? [{ label: product.category.name, href: `/categories/${product.category.slug}` }]
      : []),
    { label: product.name },
  ];

  const breadcrumbLd = breadcrumbJsonLd([
    { name: 'Home', href: '/' },
    { name: 'Categories', href: '/categories' },
    ...(product.category?.slug
      ? [{ name: product.category.name, href: `/categories/${product.category.slug}` }]
      : []),
    { name: product.name, href: `/products/${slug}` },
  ]);

  const faqs = product.pdpContent?.faqs;

  return (
    <div className="pb-8">
    <ShopContainer>
      <JsonLd data={productJsonLd(product)} />
      <JsonLd data={breadcrumbLd} />
      {faqs?.length ? <JsonLd data={faqJsonLd(faqs)} /> : null}
      <Breadcrumbs items={breadcrumbItems} />
      <RecentlyViewedTracker
        product={{
          id: product.id,
          name: product.name,
          slug: product.slug,
          basePrice: product.basePrice,
          compareAtPrice: product.compareAtPrice,
          imageUrl: product.imageUrl,
          brandName: product.brand?.name ?? null,
          isFeatured: product.isFeatured,
        }}
      />
      <ProductPageLayout product={product} />
    </ShopContainer>
    </div>
  );
}
