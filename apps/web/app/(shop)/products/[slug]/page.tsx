import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { catalogApi } from '@/lib/api';
import { ApiClientError } from '@/lib/api-client';
import { Breadcrumbs, type BreadcrumbItem } from '@/components/common/Breadcrumbs';
import { ProductPageLayout } from '@/components/products/pdp';
import { RecentlyViewedTracker } from '@/components/search/RecentlyViewedTracker';
import { MetaViewContent } from '@/components/analytics/MetaViewContent';
import { JsonLd } from '@/components/seo/JsonLd';
import { productJsonLd, faqJsonLd } from '@/lib/json-ld';
import { productGroupJsonLd } from '@/lib/seo/product-group';
import { productMeta } from '@/lib/seo-engine';
import { followLegacyRedirect } from '@/lib/seo/legacy-redirect';
import type { StorefrontPdpResponse } from '@repo/types';
import { pdpContentSections, pdpMediaImages } from '@/lib/product-view/adapters';
import { preload } from 'react-dom';
import { renditionSources } from '@/lib/rendition-sources';
import { GALLERY_SLIDE_SIZES } from '@/components/products/pdp/gallery-sizes';

export const revalidate = 60;

/**
 * Opts this route into ISR. Without `generateStaticParams`, a dynamic
 * segment is server-rendered on every request and `revalidate` above only
 * governs the fetch data cache — the last build's prerender manifest listed
 * zero dynamic routes, so every product click paid a full Vercel render and
 * a Railway round-trip, and `<Link>` could prefetch nothing but the loading
 * boundary. Returning no params defers generation to first visit; the page
 * is then served from the full-route cache (and fully prefetchable) until
 * `revalidate` elapses or the PIM's on-demand revalidation tags it.
 */
export async function generateStaticParams(): Promise<Array<{ slug: string }>> {
  return [];
}
export const dynamicParams = true;

interface ProductPageProps {
  params: Promise<{ slug: string }>;
}

/** Reads a single-valued PIM attribute (material, colour…) if the product carries one. */
function attributeValue(
  product: StorefrontPdpResponse['product'],
  codes: string[],
): string | null {
  for (const attr of product.attributes ?? []) {
    if (!codes.includes(attr.code)) continue;
    const v = attr.value;
    if (typeof v === 'string' && v.trim()) return v.trim();
    if (Array.isArray(v) && v.length && typeof v[0] === 'string') return v.join(', ');
  }
  return null;
}

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  // notFound() must be called OUTSIDE any try-catch so it propagates before the HTTP response
  // starts streaming (crawlers listed in next.config `htmlLimitedBots` block on metadata, so
  // they receive a real 404 status rather than a 200 shell).
  let data: StorefrontPdpResponse | undefined;
  try {
    const res = await catalogApi.getProduct(slug);
    data = res.data ?? undefined;
  } catch (err) {
    // Confirmed 404 from the API → try a recorded slug rename, else hard 404.
    if (err instanceof ApiClientError && err.status === 404) {
      await followLegacyRedirect(`/products/${slug}`);
      notFound();
    }
    // Anything else (a 429 from the API's per-IP limit during a crawl burst, a
    // 5xx, a network error) is transient. Throwing keeps ISR serving the last
    // good page; returning "Product Not Found" here used to cache a noindex
    // page for a live product (97 of 483 products in the 2026-10-30 crawl).
    throw err;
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

  let data: StorefrontPdpResponse | undefined;
  try {
    // Anonymous and therefore cacheable — see catalogApi.getProduct. Reading
    // cookies here would also opt this route back into dynamic rendering,
    // undoing the SiteChrome fix.
    const res = await catalogApi.getProduct(slug);
    data = res.data ?? undefined;
  } catch (err) {
    if (!(err instanceof ApiClientError && err.status === 404)) throw err;
    await followLegacyRedirect(`/products/${slug}`);
    notFound();
  }

  if (!data?.product) notFound();
  const product = data.product;
  const sections = pdpContentSections(product);
  const images = pdpMediaImages(product);
  const thumb = images[0]?.url ?? null;

  // The first gallery slide is the LCP element. Hint it from <head> so its
  // download starts before the browser has parsed the ~200 KB of HTML above
  // it, using the same renditions and sizes the gallery renders (a mismatch
  // would download the picture twice).
  const hero = images[0] ? renditionSources(images[0].url, images[0].variants, 'detail', images[0].width) : null;
  if (hero) {
    preload(hero.src, {
      as: 'image',
      fetchPriority: 'high',
      ...(hero.srcSet ? { imageSrcSet: hero.srcSet, imageSizes: GALLERY_SLIDE_SIZES } : {}),
    });
  }
  const category = product.general.category;
  const subcategory = product.general.subcategory ?? null;
  const categoryPath = category?.slug ? `/categories/${category.slug.toLowerCase()}` : null;

  // Home › Categories › {Category} › {Subcategory} › {Product}. One list drives
  // both the visible trail and the BreadcrumbList schema.
  const breadcrumbItems: BreadcrumbItem[] = [
    { label: 'Categories', href: '/categories' },
    ...(categoryPath ? [{ label: category.name, href: categoryPath }] : []),
    ...(categoryPath && subcategory?.slug
      ? [{ label: subcategory.name, href: `${categoryPath}/${subcategory.slug.toLowerCase()}` }]
      : []),
    { label: product.general.name },
  ];

  const faqs = sections.faqs;
  const defaultVariant = product.variants.find((v) => v.isDefault) ?? product.variants[0];

  return (
    <div className="pb-8">
      {/* Same box as ShopContainer, minus its top padding below md: the gallery
          is full-bleed on phones and should start right under the header, the
          way every big Indian shopping app does it — a 32px cream band above
          the photo just pushed the product further down the first screen. */}
      <div className="container mx-auto px-4 pb-8 pt-0 md:py-12">
        <JsonLd
          data={productGroupJsonLd(productJsonLd({
            name: product.general.name,
            slug: product.slug,
            description: product.general.description ?? null,
            shortDescription: product.general.shortDescription ?? null,
            imageUrl: thumb,
            images,
            brand: product.general.brand,
            categoryName: category?.name ?? null,
            basePrice: product.pricing.sellingPrice,
            compareAtPrice: product.pricing.compareAtPrice,
            defaultSku: defaultVariant?.sku ?? null,
            gtin: defaultVariant?.barcode ?? null,
            mpn: defaultVariant?.mpn ?? null,
            ageMinMonths: product.general.ageMin,
            ageMaxMonths: product.general.ageMax,
            material: attributeValue(product, ['material', 'materials']),
            color: attributeValue(product, ['color', 'colour']),
            returnPolicyText: product.compliance?.returnPolicy ?? null,
            freeShippingThreshold: data.offers?.freeShippingThreshold ?? null,
            averageRating: product.reviews?.summary?.averageRating,
            reviewCount: product.reviews?.summary?.reviewCount,
            reviews: product.reviews.items?.map((r) => ({
              rating: r.rating,
              comment: r.comment,
              authorName: r.authorName,
              createdAt: (r as { createdAt?: string | null }).createdAt ?? null,
            })),
            inStock: product.variants.some((v) => v.inventory?.inStock),
          }),
          product.variants.map((v) => ({
            sku: v.sku,
            barcode: v.barcode,
            mpn: v.mpn ?? null,
            status: v.status,
            attributes: v.attributes ?? {},
            sellingPrice: v.pricing.sellingPrice,
            mrp: v.pricing.mrp ?? v.pricing.compareAtPrice,
            inStock: Boolean(v.inventory?.inStock),
            imageUrl: images.find((i) => i.variantId === v.id)?.url ?? null,
          })),
          { freeShippingThreshold: data.offers?.freeShippingThreshold ?? null },
          )}
        />
        {faqs?.length ? <JsonLd data={faqJsonLd(faqs)} /> : null}
        {/* Breadcrumbs hidden on mobile — MobileInnerHeader's back arrow serves navigation.
            The BreadcrumbList schema is emitted regardless of viewport. */}
        <div className="hidden lg:block">
          <Breadcrumbs items={breadcrumbItems} withJsonLd currentPath={`/products/${product.slug}`} />
        </div>
        <MetaViewContent
          id={product.slug}
          name={product.general.name}
          brand={product.general.brand?.name ?? null}
          price={product.pricing.sellingPrice}
          category={category?.name ?? null}
        />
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
      </div>
    </div>
  );
}
