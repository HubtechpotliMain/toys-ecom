'use client';

import { useState } from 'react';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { ShoppingCart, Heart, Minus, Plus } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Badge } from '@repo/ui/badge';
import type { ProductDetail } from '@repo/types';
import { useCart } from '@/hooks/use-cart';
import { formatPrice, calculateDiscount, variantLabel } from '@/lib/format';
import { cn } from '@/lib/utils';

interface ProductDetailViewProps {
  product: ProductDetail;
}

export function ProductDetailView({ product }: ProductDetailViewProps) {
  const { addItem, isAdding } = useCart();
  const defaultVariant = product.variants.find((v) => v.inStock) ?? product.variants[0];
  const [selectedVariantId, setSelectedVariantId] = useState(defaultVariant?.id ?? '');
  const [quantity, setQuantity] = useState(1);
  const [selectedImage, setSelectedImage] = useState(0);

  const selectedVariant = product.variants.find((v) => v.id === selectedVariantId);
  const displayPrice = selectedVariant?.price ?? product.basePrice;
  const discount = calculateDiscount(displayPrice, product.compareAtPrice);
  const images = product.images.length > 0
    ? product.images
    : product.imageUrl
      ? [{ id: 'main', url: product.imageUrl, alt: product.name, sortOrder: 0 }]
      : [];

  const handleAddToCart = () => {
    if (!selectedVariantId) return;
    addItem({ variantId: selectedVariantId, quantity });
  };

  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <div className="space-y-4">
        <motion.div
          key={selectedImage}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="relative aspect-square overflow-hidden rounded-lg bg-muted"
        >
          {images[selectedImage] ? (
            <Image
              src={images[selectedImage].url}
              alt={images[selectedImage].alt ?? product.name}
              fill
              className="object-cover"
              sizes="(max-width: 1024px) 100vw, 50vw"
              priority
            />
          ) : (
            <div className="flex h-full items-center justify-center text-muted-foreground">
              No image available
            </div>
          )}
          {discount && (
            <Badge className="absolute left-3 top-3" variant="destructive">
              -{discount}% OFF
            </Badge>
          )}
        </motion.div>
        {images.length > 1 && (
          <div className="flex gap-2 overflow-x-auto">
            {images.map((img, i) => (
              <button
                key={img.id}
                type="button"
                onClick={() => setSelectedImage(i)}
                className={cn(
                  'relative h-16 w-16 shrink-0 overflow-hidden rounded-md border-2',
                  selectedImage === i ? 'border-primary' : 'border-transparent',
                )}
              >
                <Image src={img.url} alt={img.alt ?? ''} fill className="object-cover" sizes="64px" />
              </button>
            ))}
          </div>
        )}
      </div>

      <div>
        {product.brandName && (
          <p className="text-sm text-muted-foreground">{product.brandName}</p>
        )}
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">{product.name}</h1>

        <div className="mt-4 flex items-baseline gap-3">
          <span className="text-2xl font-bold text-primary">{formatPrice(displayPrice)}</span>
          {product.compareAtPrice && (
            <span className="text-lg text-muted-foreground line-through">
              {formatPrice(product.compareAtPrice)}
            </span>
          )}
        </div>

        {product.shortDescription && (
          <p className="mt-4 text-muted-foreground">{product.shortDescription}</p>
        )}

        {product.variants.length > 1 && (
          <div className="mt-6">
            <p className="mb-2 text-sm font-medium">Select variant</p>
            <div className="flex flex-wrap gap-2">
              {product.variants.map((variant) => (
                <Button
                  key={variant.id}
                  variant={selectedVariantId === variant.id ? 'default' : 'outline'}
                  size="sm"
                  disabled={!variant.inStock}
                  onClick={() => setSelectedVariantId(variant.id)}
                >
                  {variantLabel(variant.attributes) || variant.sku}
                  {!variant.inStock && ' (Out of stock)'}
                </Button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-6 flex items-center gap-4">
          <div className="flex items-center rounded-md border">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setQuantity(Math.max(1, quantity - 1))}
              aria-label="Decrease quantity"
            >
              <Minus className="h-4 w-4" />
            </Button>
            <span className="w-10 text-center text-sm font-medium">{quantity}</span>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setQuantity(Math.min(99, quantity + 1))}
              aria-label="Increase quantity"
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>

          <Button
            size="lg"
            className="flex-1"
            onClick={handleAddToCart}
            disabled={!selectedVariant?.inStock || isAdding}
          >
            <ShoppingCart className="mr-2 h-4 w-4" />
            {isAdding ? 'Adding...' : 'Add to Cart'}
          </Button>

          <Button variant="outline" size="icon" aria-label="Add to wishlist">
            <Heart className="h-4 w-4" />
          </Button>
        </div>

        {product.description && (
          <div className="mt-8 border-t pt-6">
            <h2 className="font-semibold">Description</h2>
            <div className="prose prose-sm mt-3 max-w-none text-muted-foreground">
              {product.description}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
