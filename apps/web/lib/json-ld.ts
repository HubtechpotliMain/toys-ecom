import type { ProductListItem } from '@repo/types';
import { absoluteUrl } from '@/lib/format';

export function productJsonLd(product: {
  name: string;
  slug: string;
  description: string | null;
  basePrice: string;
  compareAtPrice: string | null;
  imageUrl: string | null;
  images?: Array<{ url: string }>;
  brandName?: string | null;
}) {
  const images = product.images?.map((i) => i.url) ?? (product.imageUrl ? [product.imageUrl] : []);

  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: product.description ?? product.name,
    image: images,
    sku: product.slug,
    brand: product.brandName
      ? { '@type': 'Brand', name: product.brandName }
      : undefined,
    offers: {
      '@type': 'Offer',
      url: absoluteUrl(`/products/${product.slug}`),
      priceCurrency: 'INR',
      price: product.basePrice,
      availability: 'https://schema.org/InStock',
    },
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
    name: 'Toy E-Com',
    url: absoluteUrl('/'),
    logo: absoluteUrl('/logo.png'),
    sameAs: [],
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
