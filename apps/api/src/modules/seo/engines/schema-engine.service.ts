import { Injectable } from '@nestjs/common';

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://khilonajunction.com';
const SITE_NAME = 'Khilona Junction';

function abs(path: string): string {
  return `${SITE}${path.startsWith('/') ? path : `/${path}`}`;
}

@Injectable()
export class SchemaEngineService {
  organization() {
    return {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: SITE_NAME,
      url: SITE,
      logo: {
        '@type': 'ImageObject',
        url: `${SITE}/branding/logo.png`,
      },
      sameAs: [],
      contactPoint: {
        '@type': 'ContactPoint',
        contactType: 'customer service',
        availableLanguage: ['English', 'Hindi'],
      },
    };
  }

  website() {
    return {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: SITE_NAME,
      url: SITE,
      potentialAction: {
        '@type': 'SearchAction',
        target: {
          '@type': 'EntryPoint',
          urlTemplate: abs('/search?q={search_term_string}'),
        },
        'query-input': 'required name=search_term_string',
      },
    };
  }

  webpage(data: { title: string; description: string; url: string; breadcrumbs?: Array<{ name: string; href: string }> }) {
    return {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: data.title,
      description: data.description,
      url: data.url,
      isPartOf: { '@id': `${SITE}/#website` },
      breadcrumb: data.breadcrumbs ? this.breadcrumb(data.breadcrumbs) : undefined,
    };
  }

  breadcrumb(items: Array<{ name: string; href: string }>) {
    return {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: items.map((item, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: item.name,
        item: abs(item.href),
      })),
    };
  }

  product(data: {
    name: string;
    slug: string;
    description: string | null;
    price: string;
    compareAtPrice?: string | null;
    imageUrl?: string | null;
    images?: string[];
    brandName?: string | null;
    sku?: string | null;
    inStock?: boolean;
    reviewCount?: number;
    averageRating?: number;
    reviews?: Array<{ rating: number; comment: string; authorName: string | null }>;
    condition?: string;
    mpn?: string | null;
  }) {
    const schema: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: data.name,
      description: data.description ?? data.name,
      url: abs(`/products/${data.slug}`),
      image: data.images?.length ? data.images : data.imageUrl ? [data.imageUrl] : [],
      sku: data.sku ?? data.slug,
      ...(data.mpn && { mpn: data.mpn }),
      ...(data.brandName && { brand: { '@type': 'Brand', name: data.brandName } }),
      offers: {
        '@type': 'Offer',
        url: abs(`/products/${data.slug}`),
        priceCurrency: 'INR',
        price: data.price,
        ...(data.compareAtPrice && { priceValidUntil: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0] }),
        availability: data.inStock !== false ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
        itemCondition: `https://schema.org/${data.condition ?? 'NewCondition'}`,
        seller: { '@type': 'Organization', name: SITE_NAME },
      },
    };

    if (data.reviewCount && data.reviewCount > 0 && data.averageRating) {
      schema.aggregateRating = {
        '@type': 'AggregateRating',
        ratingValue: data.averageRating.toFixed(1),
        reviewCount: data.reviewCount,
        bestRating: 5,
        worstRating: 1,
      };
    }

    if (data.reviews?.length) {
      schema.review = data.reviews.slice(0, 5).map((r) => ({
        '@type': 'Review',
        reviewRating: { '@type': 'Rating', ratingValue: r.rating, bestRating: 5 },
        author: { '@type': 'Person', name: r.authorName ?? 'Customer' },
        reviewBody: r.comment,
      }));
    }

    return schema;
  }

  collectionPage(data: {
    name: string;
    slug: string;
    type: 'categories' | 'collections' | 'brands' | string;
    description: string | null;
    products?: Array<{ name: string; slug: string }>;
  }) {
    return {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: data.name,
      description: data.description ?? data.name,
      url: abs(`/${data.type}/${data.slug}`),
      mainEntity: {
        '@type': 'ItemList',
        itemListElement: (data.products ?? []).slice(0, 20).map((p, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          url: abs(`/products/${p.slug}`),
          name: p.name,
        })),
      },
    };
  }

  brand(data: {
    name: string;
    slug: string;
    description: string | null;
    logoUrl?: string | null;
    websiteUrl?: string | null;
    products?: Array<{ name: string; slug: string }>;
  }) {
    return {
      '@context': 'https://schema.org',
      '@type': 'Brand',
      name: data.name,
      description: data.description ?? data.name,
      url: abs(`/brands/${data.slug}`),
      ...(data.logoUrl && { logo: { '@type': 'ImageObject', url: data.logoUrl } }),
      ...(data.websiteUrl && { sameAs: [data.websiteUrl] }),
      ...(data.products?.length && {
        hasOfferCatalog: {
          '@type': 'OfferCatalog',
          name: `${data.name} Products`,
          itemListElement: data.products.slice(0, 20).map((p, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            url: abs(`/products/${p.slug}`),
            name: p.name,
          })),
        },
      }),
    };
  }

  article(data: {
    title: string;
    slug: string;
    excerpt?: string | null;
    content?: string;
    imageUrl?: string | null;
    authorName?: string | null;
    publishedAt?: string | null;
    updatedAt?: string | null;
  }) {
    return {
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      headline: data.title,
      description: data.excerpt ?? data.title,
      url: abs(`/blog/${data.slug}`),
      ...(data.imageUrl && { image: { '@type': 'ImageObject', url: data.imageUrl } }),
      ...(data.publishedAt && { datePublished: data.publishedAt }),
      ...(data.updatedAt && { dateModified: data.updatedAt }),
      author: {
        '@type': 'Person',
        name: data.authorName ?? SITE_NAME,
      },
      publisher: {
        '@type': 'Organization',
        name: SITE_NAME,
        logo: { '@type': 'ImageObject', url: `${SITE}/branding/logo.png` },
      },
      mainEntityOfPage: { '@type': 'WebPage', '@id': abs(`/blog/${data.slug}`) },
    };
  }

  faqPage(faqs: Array<{ question: string; answer: string }>) {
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

  imageObject(data: {
    url: string;
    alt?: string | null;
    caption?: string | null;
    width?: number;
    height?: number;
    contentUrl?: string;
  }) {
    return {
      '@context': 'https://schema.org',
      '@type': 'ImageObject',
      url: data.url,
      contentUrl: data.contentUrl ?? data.url,
      ...(data.alt && { name: data.alt }),
      ...(data.caption && { caption: data.caption }),
      ...(data.width && { width: data.width }),
      ...(data.height && { height: data.height }),
    };
  }

  videoObject(data: {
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

  localBusiness() {
    return {
      '@context': 'https://schema.org',
      '@type': 'LocalBusiness',
      name: SITE_NAME,
      url: SITE,
      description: "India's premium toy destination for children of all ages.",
      priceRange: '₹₹',
      currenciesAccepted: 'INR',
      paymentAccepted: 'Cash, Credit Card, UPI, Net Banking',
      areaServed: 'India',
    };
  }

  /** Combine multiple schemas into @graph */
  graph(schemas: Record<string, unknown>[]) {
    return {
      '@context': 'https://schema.org',
      '@graph': schemas,
    };
  }
}
