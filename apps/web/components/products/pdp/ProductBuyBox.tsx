'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Heart, Minus, Plus, Share2, ShoppingCart, Bell, Scale } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Badge } from '@repo/ui/badge';
import { RatingStars } from '@repo/ui/rating-stars';
import { cartBump, wishlistHeart } from '@repo/ui/motion';
import type { PDPView } from '@repo/types';
import { useCart } from '@/hooks/use-cart';
import { useWishlist } from '@/hooks/use-wishlist';
import { useCompare } from '@/hooks/use-compare';
import { formatPrice, variantLabel } from '@/lib/format';
import { cn } from '@/lib/utils';
import { getDisplayPrice, variantInStock } from './utils';
import { ProductPricing } from './ProductPricing';
import { pdpMediaImages } from '@/lib/product-view/adapters';

interface ProductBuyBoxProps {
  product: PDPView;
  onVariantChange?: (variantId: string) => void;
}

export function ProductBuyBox({ product, onVariantChange }: ProductBuyBoxProps) {
  const router = useRouter();
  const { addItem, isAdding } = useCart();
  const { isWishlisted, toggle: toggleWishlist } = useWishlist();
  const { toggle: toggleCompare, hasItem: inCompare } = useCompare();
  const buyBoxRef = useRef<HTMLDivElement>(null);
  const defaultVariant =
    product.variants.find((v) => v.isDefault && v.inventory?.inStock) ??
    product.variants.find((v) => v.inventory?.inStock) ??
    product.variants[0];
  const [selectedVariantId, setSelectedVariantId] = useState(defaultVariant?.id ?? '');
  const [quantity, setQuantity] = useState(1);

  const selectedVariant = product.variants.find((v) => v.id === selectedVariantId);
  const wishlisted = selectedVariantId ? isWishlisted(selectedVariantId) : false;
  const compared = inCompare(product.id);
  const { price, compareAt, discount } = getDisplayPrice(product, selectedVariant);
  const thumb = pdpMediaImages(product)[0]?.url ?? null;

  useEffect(() => {
    onVariantChange?.(selectedVariantId);
  }, [selectedVariantId, onVariantChange]);

  const handleAddToCart = () => {
    if (!selectedVariantId || !variantInStock(selectedVariant)) return;
    addItem({ variantId: selectedVariantId, quantity });
  };

  const handleBuyNow = () => {
    if (!selectedVariantId || !variantInStock(selectedVariant)) return;
    addItem({ variantId: selectedVariantId, quantity });
    router.push('/checkout');
  };

  const handleWishlist = () => {
    if (!selectedVariantId || !selectedVariant) return;
    toggleWishlist({
      variantId: selectedVariantId,
      card: {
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
          sellingPrice: selectedVariant.pricing?.sellingPrice ?? product.pricing?.sellingPrice ?? '0',
          mrp: selectedVariant.pricing?.mrp ?? product.pricing?.mrp ?? null,
          compareAtPrice:
            selectedVariant.pricing?.compareAtPrice ?? product.pricing?.compareAtPrice ?? null,
          currency: 'INR' as const,
          discountPercent:
            selectedVariant.pricing?.discountPercent ?? product.pricing?.discountPercent ?? null,
        },
        inStock: Boolean(selectedVariant.inventory?.inStock),
        flags: product.general.flags,
        averageRating: product.reviews?.summary?.averageRating || null,
        reviewCount: product.reviews?.summary?.reviewCount ?? 0,
      },
    });
  };

  const handleCompare = () => {
    toggleCompare({
      productId: product.id,
      slug: product.slug,
      name: product.general.name,
      imageUrl: thumb,
      basePrice: selectedVariant?.pricing.sellingPrice ?? product.pricing.sellingPrice,
    });
  };

  const handleShare = async () => {
    const url = window.location.href;
    if (navigator.share) {
      await navigator.share({ title: product.general.name, url });
    } else {
      await navigator.clipboard.writeText(url);
    }
  };

  const avgRating = product.reviews.summary.averageRating;
  const reviewCount = product.reviews.summary.reviewCount;

  return (
    <div ref={buyBoxRef} id="product-buy-box" className="space-y-5">
      {product.general.brand && (
        <Link
          href={`/brands/${product.general.brand.slug}`}
          className="text-sm font-medium text-primary hover:underline"
        >
          {product.general.brand.name}
        </Link>
      )}
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{product.general.name}</h1>

      {(selectedVariant?.sku || selectedVariant?.mpn) && (
        <p className="text-xs text-muted-foreground">
          {selectedVariant?.sku ? <>SKU: {selectedVariant.sku}</> : null}
          {selectedVariant?.sku && selectedVariant?.mpn ? ' · ' : null}
          {selectedVariant?.mpn ? <>MPN: {selectedVariant.mpn}</> : null}
        </p>
      )}

      {reviewCount > 0 && (
        <div className="flex items-center gap-2">
          <RatingStars rating={avgRating} size="sm" />
          <span className="text-sm text-muted-foreground">
            {avgRating.toFixed(1)} ({reviewCount} reviews)
          </span>
        </div>
      )}

      <ProductPricing price={price} compareAt={compareAt} discount={discount} gstRate={product.pricing.gstRate} />

      <div aria-live="polite" className="flex flex-wrap items-center gap-2 text-sm">
        {variantInStock(selectedVariant) ? (
          selectedVariant?.inventory.lowStock ? (
            <Badge variant="secondary">Only {selectedVariant.inventory.quantity} left</Badge>
          ) : (
            <Badge variant="outline" className="border-green-200 bg-green-50 text-green-700">
              In Stock
            </Badge>
          )
        ) : (
          <Badge variant="destructive">Out of Stock</Badge>
        )}
      </div>

      {product.variants.length > 1 && (
        <div>
          <p className="mb-2 text-sm font-medium">Select variant</p>
          <div className="flex flex-wrap gap-2">
            {product.variants.map((variant) => (
              <Button
                key={variant.id}
                variant={selectedVariantId === variant.id ? 'default' : 'outline'}
                size="sm"
                disabled={!variant.inventory.inStock}
                onClick={() => setSelectedVariantId(variant.id)}
                className="min-h-11"
              >
                {variantLabel(variant.attributes) || variant.sku}
                {!variant.inventory.inStock && ' (OOS)'}
              </Button>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center rounded-md border">
          <Button
            variant="ghost"
            size="icon"
            className="min-h-11 min-w-11"
            onClick={() => setQuantity(Math.max(1, quantity - 1))}
            aria-label="Decrease quantity"
          >
            <Minus className="h-4 w-4" />
          </Button>
          <span className="w-10 text-center text-sm font-medium">{quantity}</span>
          <Button
            variant="ghost"
            size="icon"
            className="min-h-11 min-w-11"
            onClick={() => setQuantity(Math.min(99, quantity + 1))}
            aria-label="Increase quantity"
          >
            <Plus className="h-4 w-4" />
          </Button>
        </div>

        {variantInStock(selectedVariant) ? (
          <>
            <motion.div animate={isAdding ? cartBump : undefined} className="min-w-[140px] flex-1">
              <Button size="lg" className="min-h-11 w-full" onClick={handleAddToCart} disabled={isAdding}>
                <ShoppingCart className="mr-2 h-4 w-4" />
                {isAdding ? 'Adding…' : 'Add to Cart'}
              </Button>
            </motion.div>
            <Button
              size="lg"
              className="min-h-11 border-transparent bg-spark-400 text-surface-ink hover:bg-spark-500"
              onClick={handleBuyNow}
            >
              Buy Now
            </Button>
          </>
        ) : (
          <Button size="lg" variant="outline" className="min-h-11 flex-1" disabled>
            <Bell className="mr-2 h-4 w-4" /> Notify Me
          </Button>
        )}

        <motion.div whileTap={wishlistHeart.tap}>
          <Button
            variant="outline"
            size="icon"
            className="min-h-11 min-w-11"
            aria-label={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
            onClick={handleWishlist}
          >
            <Heart className={cn('h-4 w-4', wishlisted && 'fill-red-500 text-red-500')} />
          </Button>
        </motion.div>

        <Button
          variant={compared ? 'default' : 'outline'}
          size="icon"
          className="min-h-11 min-w-11"
          aria-label={compared ? 'Remove from compare' : 'Add to compare'}
          onClick={handleCompare}
        >
          <Scale className="h-4 w-4" />
        </Button>

        <Button variant="outline" size="icon" className="min-h-11 min-w-11" aria-label="Share product" onClick={handleShare}>
          <Share2 className="h-4 w-4" />
        </Button>
      </div>

      {product.general.shortDescription && (
        <p className="text-muted-foreground">{product.general.shortDescription}</p>
      )}
    </div>
  );
}
