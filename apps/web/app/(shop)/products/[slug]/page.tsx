import { ShopContainer } from '@/components/layout/ShopContainer';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { catalogApi } from '@/lib/api';
import { Breadcrumbs } from '@/components/common/Breadcrumbs';
import { ProductPageLayout } from '@/components/products/pdp';
import { RecentlyViewedTracker } from '@/components/search/RecentlyViewedTracker';
import { JsonLd } from '@/components/seo/JsonLd';
import { productJsonLd, breadcrumbJsonLd, faqJsonLd } from '@/lib/json-ld';
import { absoluteUrl } from '@/lib/format';
import { getAccessToken, ensureGuestId } from '@/lib/auth-server';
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
    if (!product) return { title: 'Product Not Found' };
    const ogImage = product.ogImageUrl ?? product.imageUrl ?? product.images[0]?.url;
    return {
      title: product.metaTitle ?? product.name,
      description: product.metaDescription ?? product.shortDescription ?? product.description ?? undefined,
      alternates: product.canonicalUrl ? { canonical: product.canonicalUrl } : { canonical: absoluteUrl(`/products/${slug}`) },
      openGraph: {
        title: product.metaTitle ?? product.name,
        description: product.metaDescription ?? product.shortDescription ?? undefined,
        images: ogImage ? [ogImage] : undefined,
        url: absoluteUrl(`/products/${slug}`),
        type: 'website',
      },
      twitter: {
        card: 'summary_large_image',
        title: product.metaTitle ?? product.name,
        description: product.metaDescription ?? product.shortDescription ?? undefined,
        images: ogImage ? [ogImage] : undefined,
      },
    };
  } catch {
    return { title: 'Product Not Found' };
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
    { label: 'Explore', href: '/explore' },
    { label: product.category.name, href: `/explore/categories/${product.category.slug}` },
    { label: product.name },
  ];

  const breadcrumbLd = breadcrumbJsonLd([
    { name: 'Home', href: '/' },
    { name: 'Explore', href: '/explore' },
    { name: product.category.name, href: `/explore/categories/${product.category.slug}` },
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
