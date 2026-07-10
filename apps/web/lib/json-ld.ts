import type { ProductListItem, ProductPagePayload } from '@repo/types';
import { BRAND_LOGO_PATHS } from '@/lib/brand-logo';
import { absoluteUrl } from '@/lib/format';

export function productJsonLd(product: ProductPagePayload | {
  name: string;
  slug: string;
  description: string | null;
  basePrice: string;
  compareAtPrice: string | null;
  imageUrl: string | null;
  images?: Array<{ url: string }>;
  brandName?: string | null;
  brand?: { name: string } | null;
  inStock?: boolean;
  reviewCount?: number;
  reviewSummary?: { averageRating: number; reviewCount: number };
  reviews?: Array<{ rating: number; comment: string; authorName: string | null }>;
  defaultSku?: string | null;
}) {
  const images = product.images?.map((i) => i.url) ?? (product.imageUrl ? [product.imageUrl] : []);
  const brandName = 'brand' in product && product.brand?.name
    ? product.brand.name
    : ('brandName' in product ? product.brandName : null);
  const inStock = 'inStock' in product ? product.inStock !== false : true;
  const reviewCount = 'reviewSummary' in product && product.reviewSummary
    ? product.reviewSummary.reviewCount
    : ('reviewCount' in product ? product.reviewCount : 0) ?? 0;
  const avgRating = 'reviewSummary' in product && product.reviewSummary
    ? product.reviewSummary.averageRating
    : 0;

  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: product.description ?? product.name,
    image: images,
    sku: ('defaultSku' in product && product.defaultSku) ? product.defaultSku : product.slug,
    brand: brandName ? { '@type': 'Brand', name: brandName } : undefined,
    offers: {
      '@type': 'Offer',
      url: absoluteUrl(`/products/${product.slug}`),
      priceCurrency: 'INR',
      price: product.basePrice,
      availability: inStock
        ? 'https://schema.org/InStock'
        : 'https://schema.org/OutOfStock',
    },
  };

  if (reviewCount > 0) {
    jsonLd.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: avgRating.toFixed(1),
      reviewCount,
      bestRating: 5,
      worstRating: 1,
    };
    const reviewSnippets = 'reviews' in product ? product.reviews : [];
    if (reviewSnippets?.length) {
      jsonLd.review = reviewSnippets.slice(0, 3).map((r) => ({
        '@type': 'Review',
        reviewRating: { '@type': 'Rating', ratingValue: r.rating, bestRating: 5 },
        author: { '@type': 'Person', name: r.authorName ?? 'Customer' },
        reviewBody: r.comment,
      }));
    }
  }

  return jsonLd;
}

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

export function categoryJsonLd(category: {
  name: string;
  slug: string;
  description: string | null;
  products?: ProductListItem[];
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: category.name,
    description: category.description ?? category.name,
    url: absoluteUrl(`/categories/${category.slug}`),
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: (category.products ?? []).map((p, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        url: absoluteUrl(`/products/${p.slug}`),
        name: p.name,
      })),
    },
  };
}

export function organizationJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'Khilona Junction',
    url: absoluteUrl('/'),
    logo: absoluteUrl(BRAND_LOGO_PATHS.png),
    sameAs: [],
  };
}

export function websiteJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'Khilona Junction',
    url: absoluteUrl('/'),
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: absoluteUrl('/search?q={search_term_string}'),
      },
      'query-input': 'required name=search_term_string',
    },
  };
}

export function blogPostingJsonLd(post: {
  title: string;
  slug: string;
  excerpt?: string | null;
  imageUrl?: string | null;
  publishedAt?: string | null;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.excerpt ?? post.title,
    url: absoluteUrl(`/blog/${post.slug}`),
    image: post.imageUrl ? [post.imageUrl] : undefined,
    datePublished: post.publishedAt ?? undefined,
    dateModified: post.publishedAt ?? undefined,
    publisher: organizationJsonLd(),
  };
}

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

export function discoveryJsonLd(
  dimension: {
    name: string;
    type: string;
    slug: string;
    description: string | null;
    canonicalPath: string | null;
    faq?: Array<{ question: string; answer: string }>;
  },
  products: ProductListItem[],
) {
  const url = absoluteUrl(dimension.canonicalPath ?? `/explore/${dimension.type}/${dimension.slug}`);
  const base = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: dimension.name,
    description: dimension.description ?? dimension.name,
    url,
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: products.map((p, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        url: absoluteUrl(`/products/${p.slug}`),
        name: p.name,
      })),
    },
  };
  if (!dimension.faq?.length) return base;
  return {
    ...base,
    '@graph': [
      base,
      {
        '@type': 'FAQPage',
        mainEntity: dimension.faq.map((f) => ({
          '@type': 'Question',
          name: f.question,
          acceptedAnswer: { '@type': 'Answer', text: f.answer },
        })),
      },
    ],
  };
}

export function collectionJsonLd(collection: {
  name: string;
  slug: string;
  description: string | null;
  products?: ProductListItem[];
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: collection.name,
    description: collection.description ?? collection.name,
    url: absoluteUrl(`/collections/${collection.slug}`),
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: (collection.products ?? []).map((p, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        url: absoluteUrl(`/products/${p.slug}`),
        name: p.name,
      })),
    },
  };
}

export function brandJsonLd(brand: {
  name: string;
  slug: string;
  description: string | null;
  logoUrl?: string | null;
  products?: ProductListItem[];
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Brand',
    name: brand.name,
    description: brand.description ?? brand.name,
    url: absoluteUrl(`/brands/${brand.slug}`),
    logo: brand.logoUrl ?? undefined,
    mainEntityOfPage: absoluteUrl(`/brands/${brand.slug}`),
    ...(brand.products?.length
      ? {
          hasOfferCatalog: {
            '@type': 'OfferCatalog',
            name: `${brand.name} products`,
            itemListElement: brand.products.map((p, i) => ({
              '@type': 'ListItem',
              position: i + 1,
              url: absoluteUrl(`/products/${p.slug}`),
              name: p.name,
            })),
          },
        }
      : {}),
  };
}
