/**
 * Enterprise SEO Engine — JSON-LD Schema Builders
 * All schema types used across the platform are defined here.
 * Never define schema markup inline in page files.
 *
 * Every builder maps ONLY data the page actually shows. Nothing here invents
 * a rating, a review, a price, an identifier or a shipping promise — a field
 * is omitted when the catalogue has no value for it.
 */
import type { SearchView } from '@repo/types';
import { BRAND_LOGO_PATHS } from '@/lib/brand-logo';
import { COMPANY } from '@/lib/company';
import { absoluteUrl } from '@/lib/format';
import { publishableBrandName } from '@/lib/brand';

const SITE_NAME = 'Khilona Junction';
const SITE_DESCRIPTION =
  "India's premium toy destination. Safe, joyful, expertly curated toys delivered across India.";

const ORG_ID = () => `${absoluteUrl('/')}#organization`;
const WEBSITE_ID = () => `${absoluteUrl('/')}#website`;

/**
 * The store's own social profiles, as entered in admin → Site chrome → Social
 * (live CMS value, 26 Nov 2026). YouTube and Pinterest were confirmed to
 * resolve to the Khilona Junction profile; Instagram, Facebook and X refuse
 * automated fetches, so they are listed in seo/QUESTIONS.md for the owner to
 * confirm.
 */
export const DEFAULT_SOCIAL_PROFILES = [
  'https://www.instagram.com/khilonajunctiononline/',
  'https://www.facebook.com/khilonajunctionofficial/',
  'https://www.youtube.com/@Khilona_Junction',
  'https://in.pinterest.com/khilonajunction/',
  'https://x.com/KhilonaJunction',
] as const;

/**
 * Social profiles for Organization.sameAs. NEXT_PUBLIC_SOCIAL_PROFILES
 * (comma-separated absolute URLs) overrides the defaults above; set it to a
 * single space to emit no sameAs at all.
 */
export function socialProfiles(): string[] {
  const raw = process.env.NEXT_PUBLIC_SOCIAL_PROFILES ?? DEFAULT_SOCIAL_PROFILES.join(',');
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter((s) => /^https?:\/\//i.test(s));
}

function toAbsolute(url: string): string {
  return url.startsWith('http') ? url : absoluteUrl(url);
}

/** Strips HTML and collapses whitespace for description fields. */
export function plainText(value: string | null | undefined, max = 5000): string {
  const text = (value ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

// ─── Core Schemas ────────────────────────────────────────────────────────────

export function organizationJsonLd() {
  const sameAs = socialProfiles();
  return {
    '@context': 'https://schema.org',
    '@type': 'OnlineStore',
    '@id': ORG_ID(),
    name: SITE_NAME,
    legalName: COMPANY.legalEntity,
    // GSTIN, from the same BusinessIdentity the invoices print.
    taxID: COMPANY.gstin,
    url: absoluteUrl('/'),
    logo: {
      '@type': 'ImageObject',
      url: absoluteUrl(BRAND_LOGO_PATHS.png),
    },
    description: SITE_DESCRIPTION,
    ...(sameAs.length ? { sameAs } : {}),
    telephone: COMPANY.phoneTel,
    email: COMPANY.emailCare,
    address: {
      '@type': 'PostalAddress',
      streetAddress: 'C-52A, LGF, Kalkaji',
      addressLocality: 'New Delhi',
      postalCode: '110019',
      addressRegion: 'Delhi',
      addressCountry: 'IN',
    },
    areaServed: { '@type': 'Country', name: 'India' },
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: 'customer service',
      telephone: COMPANY.phoneTel,
      email: COMPANY.emailCare,
      availableLanguage: ['English', 'Hindi'],
      areaServed: 'IN',
    },
    // Organisation-level return policy (Google reads it for every listing).
    // Only what the published policy states: a 7-day window from delivery
    // (/returns, ProductReturnPolicy). No returnFees / returnMethod: the
    // policy does not say who pays return shipping (seo/QUESTIONS.md).
    hasMerchantReturnPolicy: {
      '@type': 'MerchantReturnPolicy',
      applicableCountry: 'IN',
      returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
      merchantReturnDays: 7,
      merchantReturnLink: absoluteUrl('/returns'),
    },
  };
}

export function websiteJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': WEBSITE_ID(),
    name: SITE_NAME,
    // Helps Google pick the site name shown above results.
    alternateName: ['KhilonaJunction', 'khilonajunction.com'],
    url: absoluteUrl('/'),
    description: SITE_DESCRIPTION,
    inLanguage: 'en-IN',
    // No SearchAction: /search is blocked in robots.txt and noindexed, and
    // Google retired the sitelinks search box, so the action pointed crawlers
    // at a URL they may not fetch.
    publisher: { '@id': ORG_ID() },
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
    isPartOf: { '@id': WEBSITE_ID() },
    publisher: { '@id': ORG_ID() },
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
      ...(item.href ? { item: toAbsolute(item.href) } : {}),
    })),
  };
}

// ─── Product ─────────────────────────────────────────────────────────────────

/** Extracts a return window in days from a free-text policy ("7-Day Return Policy…"). */
export function parseReturnDays(policy: string | null | undefined): number | null {
  if (!policy) return null;
  const m = /(\d{1,3})\s*-?\s*day/i.exec(policy);
  const days = m ? Number(m[1]) : NaN;
  return Number.isFinite(days) && days > 0 && days <= 365 ? days : null;
}

/** Accepts a minimal PDP-derived shape (not ProductPagePayload). */
/** products.age_max uses 999 as "no upper limit"; never publish it as a real age. */
const OPEN_ENDED_AGE_MONTHS = 900;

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
  categoryName?: string | null;
  inStock?: boolean;
  reviewCount?: number;
  averageRating?: number | null;
  reviewSummary?: { averageRating: number; reviewCount: number };
  reviews?: Array<{ rating: number; comment: string; authorName: string | null; createdAt?: string | null }>;
  defaultSku?: string | null;
  gtin?: string | null;
  mpn?: string | null;
  shortDescription?: string | null;
  /** Months, as stored by the PIM. */
  ageMinMonths?: number | null;
  ageMaxMonths?: number | null;
  material?: string | null;
  color?: string | null;
  returnPolicyText?: string | null;
  /**
   * Order value (INR) from which delivery is free, as the product page shows
   * it. Shipping is only described when this product alone reaches it.
   */
  freeShippingThreshold?: number | null;
}) {
  const images = (product.images ?? []).map((i) => (typeof i === 'string' ? i : i.url)).map(toAbsolute);
  if (!images.length && product.imageUrl) images.push(toAbsolute(product.imageUrl));

  const brandName = publishableBrandName(
    'brand' in product && product.brand?.name
      ? product.brand.name
      : 'brandName' in product
        ? (product.brandName ?? null)
        : null,
  );

  const inStock = 'inStock' in product ? product.inStock !== false : true;

  const reviewSummary =
    'reviewSummary' in product && product.reviewSummary
      ? product.reviewSummary
      : {
          reviewCount: ('reviewCount' in product ? product.reviewCount : 0) ?? 0,
          averageRating: ('averageRating' in product ? product.averageRating : 0) ?? 0,
        };

  const url = absoluteUrl(`/products/${product.slug}`);
  const price = Number(product.basePrice);
  const returnDays = parseReturnDays(product.returnPolicyText);

  // The MRP the page shows struck through. Only a genuine higher list price.
  const listPrice = Number(product.compareAtPrice);
  const hasListPrice = Number.isFinite(price) && Number.isFinite(listPrice) && listPrice > price;

  // Free delivery is a fact only when this product by itself reaches the
  // free-shipping order value. Below it the fee depends on the whole cart, so
  // nothing is stated. No delivery time is given: none is promised on the page.
  const threshold = Number(product.freeShippingThreshold);
  const shipsFree =
    product.freeShippingThreshold != null && Number.isFinite(threshold) && threshold >= 0 && Number.isFinite(price) && price >= threshold;

  const offer: Record<string, unknown> = {
    '@type': 'Offer',
    url,
    priceCurrency: 'INR',
    price: Number.isFinite(price) ? price.toFixed(2) : product.basePrice,
    availability: inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
    itemCondition: 'https://schema.org/NewCondition',
    seller: { '@id': ORG_ID() },
    ...(hasListPrice
      ? {
          priceSpecification: {
            '@type': 'UnitPriceSpecification',
            priceType: 'https://schema.org/StrikethroughPrice',
            price: listPrice.toFixed(2),
            priceCurrency: 'INR',
          },
        }
      : {}),
    ...(shipsFree
      ? {
          shippingDetails: {
            '@type': 'OfferShippingDetails',
            shippingRate: { '@type': 'MonetaryAmount', value: '0.00', currency: 'INR' },
            shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'IN' },
          },
        }
      : {}),
    // Only stated when the product page itself shows a return window.
    ...(returnDays
      ? {
          hasMerchantReturnPolicy: {
            '@type': 'MerchantReturnPolicy',
            applicableCountry: 'IN',
            returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
            merchantReturnDays: returnDays,
            returnMethod: 'https://schema.org/ReturnByMail',
            // No returnFees: the published return policy does not say who pays
            // for return shipping, so "FreeReturn" was an unsupported claim.
          },
        }
      : {}),
  };

  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    '@id': `${url}#product`,
    name: product.name,
    description:
      plainText(product.description) ||
      plainText('shortDescription' in product ? product.shortDescription : null) ||
      product.name,
    url,
    image: images,
    sku: 'defaultSku' in product && product.defaultSku ? product.defaultSku : product.slug,
    ...('gtin' in product && product.gtin ? { gtin: product.gtin } : {}),
    ...('mpn' in product && product.mpn ? { mpn: product.mpn } : {}),
    ...(brandName && { brand: { '@type': 'Brand', name: brandName } }),
    ...(product.categoryName ? { category: product.categoryName } : {}),
    ...(product.material ? { material: product.material } : {}),
    ...(product.color ? { color: product.color } : {}),
    ...(product.ageMinMonths != null || product.ageMaxMonths != null
      ? {
          audience: {
            '@type': 'PeopleAudience',
            ...(product.ageMinMonths != null
              ? { suggestedMinAge: { '@type': 'QuantitativeValue', value: Math.round((product.ageMinMonths / 12) * 10) / 10, unitCode: 'ANN' } }
              : {}),
            ...(product.ageMaxMonths != null && product.ageMaxMonths < OPEN_ENDED_AGE_MONTHS
              ? { suggestedMaxAge: { '@type': 'QuantitativeValue', value: Math.round((product.ageMaxMonths / 12) * 10) / 10, unitCode: 'ANN' } }
              : {}),
          },
        }
      : {}),
    offers: offer,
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
      reviewRating: { '@type': 'Rating', ratingValue: r.rating, bestRating: 5, worstRating: 1 },
      author: { '@type': 'Person', name: r.authorName ?? 'Customer' },
      reviewBody: r.comment,
      ...(r.createdAt ? { datePublished: r.createdAt } : {}),
    }));
  }

  return jsonLd;
}

// ─── Category / Collection ───────────────────────────────────────────────────

function itemList(products: SearchView[], total?: number) {
  const items = products.slice(0, 24);
  return {
    '@type': 'ItemList',
    ...(total != null ? { numberOfItems: total } : {}),
    itemListElement: items.map((p, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      url: absoluteUrl(`/products/${p.slug}`),
      name: p.name,
    })),
  };
}

export function categoryJsonLd(category: {
  name: string;
  /** Canonical path of THIS listing — `/categories/x` or `/categories/x/y`. */
  path: string;
  description: string | null;
  imageUrl?: string | null;
  products?: SearchView[];
  totalProducts?: number;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: category.name,
    description: plainText(category.description) || category.name,
    url: absoluteUrl(category.path),
    isPartOf: { '@id': WEBSITE_ID() },
    ...(category.imageUrl && { image: { '@type': 'ImageObject', url: toAbsolute(category.imageUrl) } }),
    mainEntity: itemList(category.products ?? [], category.totalProducts),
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
    description: plainText(collection.description) || collection.name,
    url: absoluteUrl(`/collections/${collection.slug}`),
    isPartOf: { '@id': WEBSITE_ID() },
    mainEntity: itemList(collection.products ?? []),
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
  const url = absoluteUrl(`/brands/${brand.slug}`);
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: `${brand.name} toys`,
    description: plainText(brand.description) || brand.name,
    url,
    isPartOf: { '@id': WEBSITE_ID() },
    about: {
      '@type': 'Brand',
      name: brand.name,
      ...(brand.logoUrl && { logo: toAbsolute(brand.logoUrl) }),
      ...(brand.websiteUrl && { sameAs: [brand.websiteUrl] }),
    },
    mainEntity: itemList(brand.products ?? []),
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
  const url = absoluteUrl(`/blog/${post.slug}`);
  return {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: plainText(post.excerpt, 300) || post.title,
    url,
    inLanguage: 'en-IN',
    ...(post.imageUrl && {
      image: { '@type': 'ImageObject', url: toAbsolute(post.imageUrl), caption: post.title },
    }),
    ...(post.publishedAt && { datePublished: post.publishedAt }),
    ...((post.updatedAt ?? post.publishedAt) && { dateModified: post.updatedAt ?? post.publishedAt }),
    author: post.authorName
      ? { '@type': 'Person', name: post.authorName }
      : { '@type': 'Organization', name: SITE_NAME, '@id': ORG_ID() },
    publisher: {
      '@type': 'Organization',
      '@id': ORG_ID(),
      name: SITE_NAME,
      logo: { '@type': 'ImageObject', url: absoluteUrl(BRAND_LOGO_PATHS.png) },
    },
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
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
      acceptedAnswer: { '@type': 'Answer', text: plainText(f.answer, 2000) },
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
  total?: number,
) {
  const url = absoluteUrl(dimension.canonicalPath ?? `/explore/${dimension.type}/${dimension.slug}`);
  const collectionSchema = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: dimension.name,
    description: plainText(dimension.description) || dimension.name,
    url,
    isPartOf: { '@id': WEBSITE_ID() },
    mainEntity: itemList(products, total),
  };

  // FAQPage only when the page actually renders those questions.
  return dimension.faq?.length
    ? { '@context': 'https://schema.org', '@graph': [collectionSchema, faqJsonLd(dimension.faq)] }
    : collectionSchema;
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

// ─── Graph Combiner ──────────────────────────────────────────────────────────

/**
 * Combine multiple schemas into a single @graph for the homepage.
 * Deliberately omits LocalBusiness — Khilona Junction is an online-only
 * retailer with India-wide delivery, not a physical storefront.
 */
export function homepageGraphJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@graph': [organizationJsonLd(), websiteJsonLd()],
  };
}

/** Combine schemas for a page that needs multiple types */
export function graphJsonLd(schemas: Record<string, unknown>[]) {
  return {
    '@context': 'https://schema.org',
    '@graph': schemas,
  };
}
