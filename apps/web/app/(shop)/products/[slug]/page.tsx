import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { catalogApi } from '@/lib/api';
import { Breadcrumbs } from '@/components/common/Breadcrumbs';
import { ProductDetailView } from '@/components/products/ProductDetailView';
import { JsonLd } from '@/components/seo/JsonLd';
import { productJsonLd } from '@/lib/json-ld';
import { absoluteUrl } from '@/lib/format';

interface ProductPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  try {
    const res = await catalogApi.getProduct(slug);
    const product = res.data;
    if (!product) return { title: 'Product Not Found' };
    return {
      title: product.metaTitle ?? product.name,
      description: product.metaDescription ?? product.shortDescription ?? product.description,
      openGraph: {
        title: product.metaTitle ?? product.name,
        description: product.metaDescription ?? product.shortDescription ?? undefined,
        images: product.imageUrl ? [product.imageUrl] : undefined,
        url: absoluteUrl(`/products/${slug}`),
      },
    };
  } catch {
    return { title: 'Product Not Found' };
  }
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { slug } = await params;

  let product;
  try {
    const res = await catalogApi.getProduct(slug);
    product = res.data;
  } catch {
    notFound();
  }

  if (!product) notFound();

  return (
    <>
      <JsonLd data={productJsonLd(product)} />
      <Breadcrumbs items={[{ label: 'Products', href: '/products' }, { label: product.name }]} />
      <ProductDetailView product={product} />
    </>
  );
}
