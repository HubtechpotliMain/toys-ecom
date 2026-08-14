'use client';

import { useMemo, useState } from 'react';
import type { PDPView } from '@repo/types';
import { ProductGallery } from './ProductGallery';
import { ProductBuyBox } from './ProductBuyBox';
import { ProductStickyBar } from './ProductStickyBar';
import { getDisplayPrice } from './utils';
import { pdpMediaImages, pdpMediaVideos } from '@/lib/product-view/adapters';

interface ProductHeroProps {
  product: PDPView;
  sidebar?: React.ReactNode;
}

export function ProductHero({ product, sidebar }: ProductHeroProps) {
  const defaultVariant = product.variants.find((v) => v.isDefault) ?? product.variants[0];
  const [selectedVariantId, setSelectedVariantId] = useState(defaultVariant?.id ?? '');
  const variant = product.variants.find((v) => v.id === selectedVariantId);
  const { discount } = getDisplayPrice(product, variant);

  const allImages = useMemo(() => pdpMediaImages(product), [product]);
  const allVideos = useMemo(() => pdpMediaVideos(product), [product]);

  const filteredImages = useMemo(() => {
    if (!variant) return allImages;

    const variantIds = new Set<string>();
    variantIds.add(variant.id);

    const hasVariantMedia = allImages.some((img) => img.variantId);
    if (!hasVariantMedia) return allImages;

    const selectedColor = variant.attributes.color ?? variant.attributes.colour ?? null;

    if (selectedColor) {
      for (const v of product.variants) {
        const vColor = v.attributes.color ?? v.attributes.colour ?? null;
        if (vColor === selectedColor) variantIds.add(v.id);
      }
    }

    const matched = allImages.filter(
      (img) => !img.variantId || variantIds.has(img.variantId),
    );
    return matched.length > 0 ? matched : allImages;
  }, [allImages, variant, product.variants]);

  return (
    <>
      <div className="grid gap-8 lg:grid-cols-12 lg:gap-10">
        <div className="lg:col-span-7">
          <ProductGallery
            name={product.general.name}
            images={filteredImages}
            videos={allVideos}
            discount={discount}
          />
        </div>
        <div className="space-y-6 lg:col-span-5 lg:sticky lg:top-24 lg:self-start">
          <ProductBuyBox product={product} onVariantChange={setSelectedVariantId} />
          {sidebar}
        </div>
      </div>
      <ProductStickyBar product={product} selectedVariantId={selectedVariantId} />
    </>
  );
}
