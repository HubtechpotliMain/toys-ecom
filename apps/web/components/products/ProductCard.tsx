'use client';

import Link from 'next/link';
import { ProductCard as ProductCardBase } from '@repo/ui/patterns/product-card';
import { Scale } from 'lucide-react';
import { Button } from '@repo/ui/button';
import type { ProductListItem } from '@repo/types';
import { formatPrice, calculateDiscount } from '@/lib/format';
import { useWishlist } from '@/hooks/use-wishlist';
import { useCompare } from '@/hooks/use-compare';
import { cn } from '@/lib/utils';
import { OptimizedImage } from '@/components/performance/OptimizedImage';
import { IMAGE_SIZE_PRESETS } from '@/lib/image-utils';

interface ProductCardProps {
  product: ProductListItem;
  priority?: boolean;
  onQuickView?: () => void;
  onQuickAdd?: () => void;
  defaultVariantId?: string;
}

export function ProductCard({ product, priority = false, onQuickView, onQuickAdd, defaultVariantId }: ProductCardProps) {
  const discount = calculateDiscount(product.basePrice, product.compareAtPrice);
  const { isWishlisted, toggle: toggleWishlist } = useWishlist();
  const { toggle: toggleCompare, hasItem } = useCompare();
  const variantId = defaultVariantId ?? `listing-${product.id}`;
  const wishlisted = isWishlisted(variantId);
  const compared = hasItem(product.id);

  return (
    <div className="group relative">
      <ProductCardBase
        href={`/products/${product.slug}`}
        name={product.name}
        price={formatPrice(product.basePrice)}
        comparePrice={product.compareAtPrice ? formatPrice(product.compareAtPrice) : null}
        discountLabel={discount ? `-${discount}%` : null}
        brandName={product.brandName}
        imageUrl={product.imageUrl}
        featured={product.isFeatured}
        onQuickView={onQuickView}
        onQuickAdd={onQuickAdd}
        onWishlist={() =>
          toggleWishlist({
            variantId,
            productId: product.id,
            productName: product.name,
            productSlug: product.slug,
            price: product.basePrice,
            compareAtPrice: product.compareAtPrice,
            imageUrl: product.imageUrl,
            brandName: product.brandName,
          })
        }
        showWishlist
        className={wishlisted ? '[&_button]:text-red-500' : undefined}
        renderLink={({ href, className, children }) => (
          <Link href={href} className={className}>
            {children}
          </Link>
        )}
        renderImage={({ src, alt, className }) => (
          <OptimizedImage
            src={src}
            alt={alt}
            fill
            sizes={IMAGE_SIZE_PRESETS.productCard}
            className={className}
            priority={priority}
          />
        )}
      />
      <Button
        type="button"
        size="icon"
        variant={compared ? 'default' : 'secondary'}
        className={cn('absolute right-2 top-12 z-10 h-8 w-8 opacity-0 shadow-soft transition-opacity group-hover:opacity-100', compared && 'opacity-100')}
        aria-label={compared ? 'Remove from compare' : 'Add to compare'}
        onClick={(e) => {
          e.preventDefault();
          toggleCompare({
            productId: product.id,
            slug: product.slug,
            name: product.name,
            imageUrl: product.imageUrl,
            basePrice: product.basePrice,
          });
        }}
      >
        <Scale className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}
