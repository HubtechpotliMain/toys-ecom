import { ShopContainer } from '@/components/layout/ShopContainer';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { catalogApi } from '@/lib/api';
import { ApiClientError } from '@/lib/api-client';
import { Breadcrumbs } from '@/components/common/Breadcrumbs';
import { ProductPageLayout } from '@/components/products/pdp';
import { RecentlyViewedTracker } from '@/components/search/RecentlyViewedTracker';
import { JsonLd } from '@/components/seo/JsonLd';
import { productJsonLd, breadcrumbJsonLd, faqJsonLd } from '@/lib/json-ld';
import { getAccessToken, ensureGuestId } from '@/lib/auth-server';
import { productMeta, fallbackMeta } from '@/lib/seo-engine';
import type { StorefrontPdpResponse } from '@repo/types';
import { pdpContentSections, pdpMediaImages } from '@/lib/product-view/adapters';

export const revalidate = 60;

interface ProductPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  // notFound() must be called OUTSIDE any try-catch so it propagates before the HTTP response
  // starts streaming. Calling it only from the page component leaves the status as 200
  // because the (shop) RSC chain may have already begun when the page component throws.
  let data: StorefrontPdpResponse | undefined;
  try {
    const guestId = await ensureGuestId();
    const token = await getAccessToken();
    const res = await catalogApi.getProduct(slug, token, guestId);
    data = res.data ?? undefined;
  } catch (err) {
    // Confirmed 404 from the API → hard 404; other errors → graceful noindex fallback
    if (err instanceof ApiClientError && err.status === 404) notFound();
    return fallbackMeta('Product Not Found');
  }
  if (!data?.product) notFound();
  const product = data.product;
  const thumb = pdpMediaImages(product)[0]?.url ?? null;
  return productMeta({
    name: product.general.name,
    slug: product.slug,
    metaTitle: product.seo?.metaTitle ?? null,
    metaDescription: product.seo?.metaDescription ?? null,
    canonicalUrl: product.seo?.canonicalUrl ?? null,
    ogImageUrl: product.seo?.ogImageUrl ?? thumb,
    ogTitle: product.seo?.ogTitle ?? null,
    ogDescription: product.seo?.ogDescription ?? null,
    robots: product.seo?.robots ?? null,
    focusKeyword: product.seo?.focusKeyword ?? null,
    twitterCard: product.seo?.twitterCard ?? null,
    imageUrl: thumb,
    shortDescription: product.general.shortDescription ?? null,
    description: product.general.description ?? null,
    brand: product.general.brand,
    basePrice: product.pricing.sellingPrice,
    ageMin: product.general.ageMin,
    ageMax: product.general.ageMax,
  });
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { slug } = await params;
  const guestId = await ensureGuestId();
  const token = await getAccessToken();

  let data: StorefrontPdpResponse | undefined;
  try {
    const res = await catalogApi.getProduct(slug, token, guestId);
    data = res.data ?? undefined;
  } catch {
    notFound();
  }

  if (!data?.product) notFound();
  const product = data.product;
  const sections = pdpContentSections(product);
  const thumb = pdpMediaImages(product)[0]?.url ?? null;

  const breadcrumbItems = [
    { label: 'Categories', href: '/categories' },
    ...(product.general.category?.slug
      ? [{ label: product.general.category.name, href: `/categories/${product.general.category.slug}` }]
      : []),
    { label: product.general.name },
  ];

  const breadcrumbLd = breadcrumbJsonLd([
    { name: 'Home', href: '/' },
    { name: 'Categories', href: '/categories' },
    ...(product.general.category?.slug
      ? [{ name: product.general.category.name, href: `/categories/${product.general.category.slug}` }]
      : []),
    { name: product.general.name, href: `/products/${slug}` },
  ]);

  const faqs = sections.faqs;
  const defaultVariant =
    product.variants.find((v) => v.isDefault) ?? product.variants[0];

  return (
    <div className="pb-8">
      <ShopContainer>
        <JsonLd
          data={productJsonLd({
            name: product.general.name,
            slug: product.slug,
            description: product.general.description ?? null,
            shortDescription: product.general.shortDescription ?? null,
            imageUrl: thumb,
            images: pdpMediaImages(product),
            brand: product.general.brand,
            basePrice: product.pricing.sellingPrice,
            compareAtPrice: product.pricing.compareAtPrice,
            defaultSku: defaultVariant?.sku ?? null,
            gtin: defaultVariant?.barcode ?? null,
            mpn: defaultVariant?.mpn ?? null,
            averageRating: product.reviews?.summary?.averageRating,
            reviewCount: product.reviews?.summary?.reviewCount,
            reviews: product.reviews.items?.map((r) => ({
              rating: r.rating,
              comment: r.comment,
              authorName: r.authorName,
            })),
            inStock: product.variants.some((v) => v.inventory?.inStock),
          })}
        />
        <JsonLd data={breadcrumbLd} />
        {faqs?.length ? <JsonLd data={faqJsonLd(faqs)} /> : null}
        {/* Breadcrumbs hidden on mobile — MobileInnerHeader's back arrow serves navigation */}
        <div className="hidden lg:block">
          <Breadcrumbs items={breadcrumbItems} />
        </div>
        <RecentlyViewedTracker
          product={{
            id: product.id,
            slug: product.slug,
            name: product.general.name,
            brand: product.general.brand
              ? {
                  id: product.general.brand.id,
                  name: product.general.brand.name,
                  slug: product.general.brand.slug,
                }
              : null,
            thumbnailUrl: thumb,
            pricing: {
              sellingPrice: product.pricing.sellingPrice,
              mrp: product.pricing.mrp,
              compareAtPrice: product.pricing.compareAtPrice,
              currency: 'INR',
              discountPercent: product.pricing.discountPercent,
            },
            inStock: product.variants.some((v) => v.inventory?.inStock),
            flags: product.general.flags,
            averageRating: product.reviews?.summary?.averageRating || null,
            reviewCount: product.reviews?.summary?.reviewCount ?? 0,
          }}
        />
        <ProductPageLayout data={data} />
      </ShopContainer>
    </div>
  );
}
