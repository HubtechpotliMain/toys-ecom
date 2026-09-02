'use client';

import { useMemo, useState } from 'react';
import type { PDPView } from '@repo/types';
import { ProductGallery } from './ProductGallery';
import { ProductBuyBox } from './ProductBuyBox';
import { ProductStickyBar } from './ProductStickyBar';
import { getDisplayPrice } from './utils';
import { pdpMediaImages, pdpMediaVideos } from '@/lib/product-view/adapters';
import { resolvePdpGalleryImages } from '@/lib/product-view/variant-media';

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
    return resolvePdpGalleryImages(allImages, variant.id);
  }, [allImages, variant]);

  const galleryKey = useMemo(
    () => `${selectedVariantId}:${filteredImages.map((img) => img.id).join(',')}`,
    [selectedVariantId, filteredImages],
  );

  return (
    <>
      <div className="grid gap-8 lg:grid-cols-12 lg:gap-10">
        <div className="lg:col-span-7">
          <ProductGallery
            key={galleryKey}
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
