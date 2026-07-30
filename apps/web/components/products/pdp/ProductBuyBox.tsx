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
import type { ProductPagePayload } from '@repo/types';
import { useCart } from '@/hooks/use-cart';
import { useWishlist } from '@/hooks/use-wishlist';
import { useCompare } from '@/hooks/use-compare';
import { formatPrice, variantLabel } from '@/lib/format';
import { cn } from '@/lib/utils';
import { getDisplayPrice } from './utils';
import { ProductPricing } from './ProductPricing';

interface ProductBuyBoxProps {
  product: ProductPagePayload;
  onVariantChange?: (variantId: string) => void;
}

export function ProductBuyBox({ product, onVariantChange }: ProductBuyBoxProps) {
  const router = useRouter();
  const { addItem, isAdding } = useCart();
  const { isWishlisted, toggle: toggleWishlist } = useWishlist();
  const { toggle: toggleCompare, hasItem: inCompare } = useCompare();
  const buyBoxRef = useRef<HTMLDivElement>(null);
  const defaultVariant = product.variants.find((v) => v.isDefault && v.inStock)
    ?? product.variants.find((v) => v.inStock)
    ?? product.variants[0];
  const [selectedVariantId, setSelectedVariantId] = useState(defaultVariant?.id ?? '');
  const [quantity, setQuantity] = useState(1);

  const selectedVariant = product.variants.find((v) => v.id === selectedVariantId);
  const wishlisted = selectedVariantId ? isWishlisted(selectedVariantId) : false;
  const compared = inCompare(product.id);
  const { price, compareAt, discount } = getDisplayPrice(product, selectedVariant);

  useEffect(() => {
    onVariantChange?.(selectedVariantId);
  }, [selectedVariantId, onVariantChange]);

  const handleAddToCart = () => {
    if (!selectedVariantId || !selectedVariant?.inStock) return;
    addItem({ variantId: selectedVariantId, quantity });
  };

  const handleBuyNow = () => {
    if (!selectedVariantId || !selectedVariant?.inStock) return;
    addItem({ variantId: selectedVariantId, quantity });
    router.push('/checkout');
  };

  const handleWishlist = () => {
    if (!selectedVariantId || !selectedVariant) return;
    toggleWishlist({
      variantId: selectedVariantId,
      productId: product.id,
      productName: product.name,
      productSlug: product.slug,
      price: selectedVariant.price,
      compareAtPrice: selectedVariant.compareAtPrice ?? product.compareAtPrice,
      imageUrl: product.imageUrl,
      brandName: product.brandName,
    });
  };

  const handleCompare = () => {
    toggleCompare({
      productId: product.id,
      slug: product.slug,
      name: product.name,
      imageUrl: product.imageUrl,
      basePrice: selectedVariant?.price ?? product.basePrice,
    });
  };

  const handleShare = async () => {
    const url = window.location.href;
    if (navigator.share) {
      await navigator.share({ title: product.name, url });
    } else {
      await navigator.clipboard.writeText(url);
    }
  };

  const avgRating = product.reviewSummary.averageRating;

  return (
    <div ref={buyBoxRef} id="product-buy-box" className="space-y-5">
      {product.brand && (
        <Link href={`/brands/${product.brand.slug}`} className="text-sm font-medium text-primary hover:underline">
          {product.brand.name}
        </Link>
      )}
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{product.name}</h1>

      {product.reviewCount > 0 && (
        <div className="flex items-center gap-2">
          <RatingStars rating={avgRating} size="sm" />
          <span className="text-sm text-muted-foreground">
            {avgRating.toFixed(1)} ({product.reviewCount} reviews)
          </span>
        </div>
      )}

      <ProductPricing price={price} compareAt={compareAt} discount={discount} gstRate={product.gstRate} />

      <div aria-live="polite" className="flex flex-wrap items-center gap-2 text-sm">
        {selectedVariant?.inStock ? (
          selectedVariant.lowStock ? (
            <Badge variant="secondary">Only {selectedVariant.stockQty} left</Badge>
          ) : (
            <Badge variant="outline" className="text-green-700 border-green-200 bg-green-50">In Stock</Badge>
          )
        ) : (
          <Badge variant="destructive">Out of Stock</Badge>
        )}
        {product.defaultSku && <span className="text-muted-foreground">SKU: {selectedVariant?.sku ?? product.defaultSku}</span>}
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
                disabled={!variant.inStock}
                onClick={() => setSelectedVariantId(variant.id)}
                className="min-h-11"
              >
                {variantLabel(variant.attributes) || variant.sku}
                {!variant.inStock && ' (OOS)'}
              </Button>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center rounded-md border">
          <Button variant="ghost" size="icon" className="min-h-11 min-w-11" onClick={() => setQuantity(Math.max(1, quantity - 1))} aria-label="Decrease quantity">
            <Minus className="h-4 w-4" />
          </Button>
          <span className="w-10 text-center text-sm font-medium">{quantity}</span>
          <Button variant="ghost" size="icon" className="min-h-11 min-w-11" onClick={() => setQuantity(Math.min(99, quantity + 1))} aria-label="Increase quantity">
            <Plus className="h-4 w-4" />
          </Button>
        </div>

        {selectedVariant?.inStock ? (
          <>
            <motion.div animate={isAdding ? cartBump : undefined} className="flex-1 min-w-[140px]">
              <Button size="lg" className="w-full min-h-11" onClick={handleAddToCart} disabled={isAdding}>
                <ShoppingCart className="mr-2 h-4 w-4" />
                {isAdding ? 'Adding…' : 'Add to Cart'}
              </Button>
            </motion.div>
            <Button
              size="lg"
              className="min-h-11 bg-spark-400 text-surface-ink hover:bg-spark-500 border-transparent"
              onClick={handleBuyNow}
            >
              Buy Now
            </Button>
          </>
        ) : (
          <Button size="lg" variant="outline" className="flex-1 min-h-11" disabled>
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

      {product.shortDescription && (
        <p className="text-muted-foreground">{product.shortDescription}</p>
      )}
    </div>
  );
}
