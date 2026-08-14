/**
 * Enterprise SEO Engine — JSON-LD Schema Builders
 * All schema types used across the platform are defined here.
 * Never define schema markup inline in page files.
 */
import type { SearchView } from '@repo/types';
import { BRAND_LOGO_PATHS } from '@/lib/brand-logo';
import { absoluteUrl } from '@/lib/format';

const SITE_NAME = 'Khilona Junction';
const SITE_DESCRIPTION = "India's premium toy destination. Safe, joyful, expertly curated toys delivered across India.";

// ─── Core Schemas ────────────────────────────────────────────────────────────

export function organizationJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': `${absoluteUrl('/')}#organization`,
    name: SITE_NAME,
    url: absoluteUrl('/'),
    logo: {
      '@type': 'ImageObject',
      url: absoluteUrl(BRAND_LOGO_PATHS.png),
    },
    description: SITE_DESCRIPTION,
    sameAs: [],
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: 'customer service',
      availableLanguage: ['English', 'Hindi'],
    },
  };
}

export function websiteJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${absoluteUrl('/')}#website`,
    name: SITE_NAME,
    url: absoluteUrl('/'),
    description: SITE_DESCRIPTION,
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: absoluteUrl('/search?q={search_term_string}'),
      },
      'query-input': 'required name=search_term_string',
    },
    publisher: { '@id': `${absoluteUrl('/')}#organization` },
  };
}

export function webpageJsonLd(data: {
  title: string;
  description: string;
  url: string;
  datePublished?: string;
  dateModified?: string;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: data.title,
    description: data.description,
    url: data.url,
    ...(data.datePublished && { datePublished: data.datePublished }),
    ...(data.dateModified && { dateModified: data.dateModified }),
    isPartOf: { '@id': `${absoluteUrl('/')}#website` },
    publisher: { '@id': `${absoluteUrl('/')}#organization` },
  };
}

// ─── Breadcrumb ──────────────────────────────────────────────────────────────

export function breadcrumbJsonLd(items: Array<{ name: string; href: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: absoluteUrl(item.href),
    })),
  };
}

// ─── Product ─────────────────────────────────────────────────────────────────

/** Accepts a minimal PDP-derived shape (not ProductPagePayload). */
export function productJsonLd(product: {
  name: string;
  slug: string;
  description: string | null;
  basePrice: string;
  compareAtPrice: string | null;
  imageUrl: string | null;
  images?: Array<{ url: string; alt?: string | null }>;
  brandName?: string | null;
  brand?: { name: string } | null;
  inStock?: boolean;
  reviewCount?: number;
  averageRating?: number | null;
  reviewSummary?: { averageRating: number; reviewCount: number };
  reviews?: Array<{ rating: number; comment: string; authorName: string | null }>;
  defaultSku?: string | null;
  gtin?: string | null;
  mpn?: string | null;
  shortDescription?: string | null;
}) {
  const images = (product.images ?? []).map((i) => typeof i === 'string' ? i : i.url);
  if (!images.length && product.imageUrl) images.push(product.imageUrl);

  const brandName =
    'brand' in product && product.brand?.name
      ? product.brand.name
      : 'brandName' in product
        ? (product.brandName ?? null)
        : null;

  const inStock = 'inStock' in product ? product.inStock !== false : true;

  const reviewSummary =
    'reviewSummary' in product && product.reviewSummary
      ? product.reviewSummary
      : {
          reviewCount: ('reviewCount' in product ? product.reviewCount : 0) ?? 0,
          averageRating: ('averageRating' in product ? product.averageRating : 0) ?? 0,
        };

  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: product.description ?? ('shortDescription' in product ? product.shortDescription : null) ?? product.name,
    url: absoluteUrl(`/products/${product.slug}`),
    image: images,
    sku: ('defaultSku' in product && product.defaultSku) ? product.defaultSku : product.slug,
    ...('gtin' in product && product.gtin ? { gtin: product.gtin } : {}),
    ...('mpn' in product && product.mpn ? { mpn: product.mpn } : {}),
    ...(brandName && { brand: { '@type': 'Brand', name: brandName } }),
    offers: {
      '@type': 'Offer',
      url: absoluteUrl(`/products/${product.slug}`),
      priceCurrency: 'INR',
      price: product.basePrice,
      availability: inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      itemCondition: 'https://schema.org/NewCondition',
      seller: { '@type': 'Organization', name: SITE_NAME },
    },
  };

  const reviewCount = Number(reviewSummary.reviewCount) || 0;
  const averageRating = Number(reviewSummary.averageRating) || 0;
  if (reviewCount > 0 && averageRating > 0) {
    jsonLd.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: averageRating.toFixed(1),
      reviewCount,
      bestRating: 5,
      worstRating: 1,
    };
  }

  const reviews = 'reviews' in product ? product.reviews : [];
  if (reviews?.length) {
    jsonLd.review = reviews.slice(0, 5).map((r) => ({
      '@type': 'Review',
      reviewRating: { '@type': 'Rating', ratingValue: r.rating, bestRating: 5 },
      author: { '@type': 'Person', name: r.authorName ?? 'Customer' },
      reviewBody: r.comment,
    }));
  }

  return jsonLd;
}

// ─── Category / Collection ───────────────────────────────────────────────────

export function categoryJsonLd(category: {
  name: string;
  slug: string;
  description: string | null;
  imageUrl?: string | null;
  products?: SearchView[];
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: category.name,
    description: category.description ?? category.name,
    url: absoluteUrl(`/categories/${category.slug}`),
    ...(category.imageUrl && { image: { '@type': 'ImageObject', url: category.imageUrl } }),
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: (category.products ?? []).slice(0, 20).map((p, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        url: absoluteUrl(`/products/${p.slug}`),
        name: p.name,
      })),
    },
  };
}

export function collectionJsonLd(collection: {
  name: string;
  slug: string;
  description: string | null;
  products?: SearchView[];
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: collection.name,
    description: collection.description ?? collection.name,
    url: absoluteUrl(`/collections/${collection.slug}`),
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: (collection.products ?? []).slice(0, 20).map((p, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        url: absoluteUrl(`/products/${p.slug}`),
        name: p.name,
      })),
    },
  };
}

// ─── Brand ───────────────────────────────────────────────────────────────────

export function brandJsonLd(brand: {
  name: string;
  slug: string;
  description: string | null;
  logoUrl?: string | null;
  websiteUrl?: string | null;
  products?: SearchView[];
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Brand',
    name: brand.name,
    description: brand.description ?? brand.name,
    url: absoluteUrl(`/brands/${brand.slug}`),
    ...(brand.logoUrl && { logo: { '@type': 'ImageObject', url: brand.logoUrl } }),
    ...(brand.websiteUrl && { sameAs: [brand.websiteUrl] }),
    mainEntityOfPage: absoluteUrl(`/brands/${brand.slug}`),
    ...(brand.products?.length && {
      hasOfferCatalog: {
        '@type': 'OfferCatalog',
        name: `${brand.name} Products`,
        itemListElement: brand.products.slice(0, 20).map((p, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          url: absoluteUrl(`/products/${p.slug}`),
          name: p.name,
        })),
      },
    }),
  };
}

// ─── Blog / Article ──────────────────────────────────────────────────────────

export function blogPostingJsonLd(post: {
  title: string;
  slug: string;
  excerpt?: string | null;
  content?: string | null;
  imageUrl?: string | null;
  authorName?: string | null;
  publishedAt?: string | null;
  updatedAt?: string | null;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.excerpt ?? post.title,
    url: absoluteUrl(`/blog/${post.slug}`),
    ...(post.imageUrl && {
      image: { '@type': 'ImageObject', url: post.imageUrl, caption: post.title },
    }),
    ...(post.publishedAt && { datePublished: post.publishedAt }),
    ...(post.updatedAt && { dateModified: post.updatedAt }),
    author: {
      '@type': 'Person',
      name: post.authorName ?? SITE_NAME,
    },
    publisher: {
      '@type': 'Organization',
      name: SITE_NAME,
      logo: { '@type': 'ImageObject', url: absoluteUrl(BRAND_LOGO_PATHS.png) },
    },
    mainEntityOfPage: { '@type': 'WebPage', '@id': absoluteUrl(`/blog/${post.slug}`) },
  };
}

// ─── FAQ ─────────────────────────────────────────────────────────────────────

export function faqJsonLd(faqs: Array<{ question: string; answer: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: { '@type': 'Answer', text: f.answer },
    })),
  };
}

// ─── Discovery ───────────────────────────────────────────────────────────────

export function discoveryJsonLd(
  dimension: {
    name: string;
    type: string;
    slug: string;
    description: string | null;
    canonicalPath: string | null;
    faq?: Array<{ question: string; answer: string }>;
  },
  products: SearchView[],
) {
  const url = absoluteUrl(dimension.canonicalPath ?? `/explore/${dimension.type}/${dimension.slug}`);
  const collectionSchema = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: dimension.name,
    description: dimension.description ?? dimension.name,
    url,
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: products.slice(0, 20).map((p, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        url: absoluteUrl(`/products/${p.slug}`),
        name: p.name,
      })),
    },
  };

  if (!dimension.faq?.length) return collectionSchema;

  return {
    '@context': 'https://schema.org',
    '@graph': [
      collectionSchema,
      faqJsonLd(dimension.faq),
    ],
  };
}

// ─── Image Object ─────────────────────────────────────────────────────────────

export function imageObjectJsonLd(data: {
  url: string;
  alt?: string | null;
  caption?: string | null;
  width?: number;
  height?: number;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ImageObject',
    url: data.url,
    contentUrl: data.url,
    ...(data.alt && { name: data.alt }),
    ...(data.caption && { caption: data.caption }),
    ...(data.width && { width: data.width }),
    ...(data.height && { height: data.height }),
  };
}

// ─── Video Object ─────────────────────────────────────────────────────────────

export function videoObjectJsonLd(data: {
  name: string;
  description: string;
  thumbnailUrl: string;
  uploadDate: string;
  contentUrl?: string;
  embedUrl?: string;
  duration?: string;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'VideoObject',
    name: data.name,
    description: data.description,
    thumbnailUrl: data.thumbnailUrl,
    uploadDate: data.uploadDate,
    ...(data.contentUrl && { contentUrl: data.contentUrl }),
    ...(data.embedUrl && { embedUrl: data.embedUrl }),
    ...(data.duration && { duration: data.duration }),
    publisher: { '@type': 'Organization', name: SITE_NAME },
  };
}

// ─── Local Business ──────────────────────────────────────────────────────────

export function localBusinessJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: SITE_NAME,
    url: absoluteUrl('/'),
    description: SITE_DESCRIPTION,
    priceRange: '₹₹',
    currenciesAccepted: 'INR',
    paymentAccepted: 'Cash, Credit Card, UPI, Net Banking',
    areaServed: 'India',
    logo: { '@type': 'ImageObject', url: absoluteUrl(BRAND_LOGO_PATHS.png) },
  };
}

// ─── Graph Combiner ──────────────────────────────────────────────────────────

/** Combine multiple schemas into a single @graph for the homepage */
export function homepageGraphJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      organizationJsonLd(),
      websiteJsonLd(),
      localBusinessJsonLd(),
    ],
  };
}

/** Combine schemas for a page that needs multiple types */
export function graphJsonLd(schemas: Record<string, unknown>[]) {
  return {
    '@context': 'https://schema.org',
    '@graph': schemas,
  };
}
