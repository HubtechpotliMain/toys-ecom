'use client';

import { useCallback, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, Scale } from 'lucide-react';
import { calculateDiscount } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useWishlist } from '@/hooks/use-wishlist';
import { useCompare } from '@/hooks/use-compare';
import { useCart } from '@/hooks/use-cart';
import { OptimizedImage } from '@/components/performance/OptimizedImage';
import { IMAGE_SIZE_PRESETS } from '@/lib/image-utils';
import { ProductBadge } from './ProductBadge';
import { ProductRating } from './ProductRating';
import { ProductPrice } from './ProductPrice';
import { ProductDispatch } from './ProductDispatch';
import { ProductCardActions } from './ProductCardActions';
import { ProductCardWishlist } from './ProductCardWishlist';
import {
  resolveBadge,
  resolveDispatch,
  resolveRating,
  type ProductCardProps,
} from './types';
import styles from './product-card.module.css';

function isRealVariantId(id?: string): id is string {
  return Boolean(id && !id.startsWith('listing-'));
}

/**
 * Product Card V2 — refine, don't reinvent.
 * Hierarchy: image → brand → title → rating → price → dispatch → CTAs.
 * Railway lives only in the dispatch line; whitespace replaces decorative chrome.
 * Hover (lift / image scale / wishlist fade) is CSS — cheap in dense grids.
 */
export function BoardingPassProductCard({
  product,
  size = 'md',
  variant = 'boarding',
  showQuickView,
  showWishlist = true,
  showCompare = false,
  showBadge = true,
  priorityImage,
  priority = false,
  defaultVariantId,
  onQuickView,
  onQuickAdd,
}: ProductCardProps) {
  const router = useRouter();
  const { addItem, isAdding } = useCart();
  const { isWishlisted, toggle: toggleWishlist } = useWishlist();
  const { toggle: toggleCompare, hasItem } = useCompare();

  const href = `/products/${product.slug}`;
  const variantId = defaultVariantId ?? `listing-${product.id}`;
  const wishlisted = isWishlisted(variantId);
  const compared = hasItem(product.id);
  const eager = priorityImage ?? priority;
  const isCatalog = variant === 'catalog';
  const quickViewEnabled =
    showQuickView ?? (isCatalog || Boolean(onQuickView));

  const discount = useMemo(
    () => calculateDiscount(product.pricing?.sellingPrice, product.pricing?.compareAtPrice),
    [product.pricing?.sellingPrice, product.pricing?.compareAtPrice],
  );
  const rating = useMemo(() => resolveRating(product), [product]);
  const badge = useMemo(() => resolveBadge(product), [product]);
  const dispatchEta = useMemo(() => resolveDispatch(product), [product]);

  const handleWishlist = useCallback(() => {
    toggleWishlist({
      variantId,
      card: {
        id: product.id,
        slug: product.slug,
        name: product.name,
        brand: product.brand,
        thumbnailUrl: product.thumbnailUrl,
        pricing: product.pricing,
        inStock: product.inStock,
        flags: product.flags,
        averageRating: product.averageRating,
        reviewCount: product.reviewCount,
      },
    });
  }, [product, toggleWishlist, variantId]);

  const handleCompare = useCallback(() => {
    toggleCompare({
      productId: product.id,
      slug: product.slug,
      name: product.name,
      imageUrl: product.thumbnailUrl,
      basePrice: product.pricing?.sellingPrice ?? '0',
    });
  }, [product, toggleCompare]);

  const handleAddToCart = useCallback(() => {
    if (onQuickAdd) {
      onQuickAdd();
      return;
    }
    if (isRealVariantId(defaultVariantId)) {
      addItem({ variantId: defaultVariantId, quantity: 1 });
      return;
    }
    router.push(href);
  }, [addItem, defaultVariantId, href, onQuickAdd, router]);

  const handleQuickView = useCallback(() => {
    if (onQuickView) {
      onQuickView();
      return;
    }
    router.push(href);
  }, [href, onQuickView, router]);

  const sizeClass =
    size === 'sm' ? styles.cardSm : size === 'lg' ? styles.cardLg : undefined;

  return (
    <article className={cn(styles.card, isCatalog && styles.cardCatalog, sizeClass)}>
      <div className={styles.media}>
        <Link href={href} className={styles.mediaLink} aria-label={`View ${product.name}`}>
          <span className={styles.imageWrap}>
            {product.thumbnailUrl ? (
              <span className={styles.imageFrame}>
                <OptimizedImage
                  src={product.thumbnailUrl}
                  alt={product.name}
                  fill
                  sizes={IMAGE_SIZE_PRESETS.productCard}
                  className={styles.image}
                  priority={eager}
                />
              </span>
            ) : (
              <span className={styles.mediaPlaceholder} aria-hidden />
            )}
          </span>
        </Link>

        <div className={styles.topBar}>
          {showBadge && badge ? <ProductBadge kind={badge} /> : <span />}
          {showWishlist ? (
            <ProductCardWishlist active={wishlisted} onToggle={handleWishlist} />
          ) : null}
        </div>

        {showCompare ? (
          <button
            type="button"
            className={cn(styles.compare, compared && styles.compareActive)}
            aria-label={compared ? 'Remove from compare' : 'Add to compare'}
            aria-pressed={compared}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              handleCompare();
            }}
          >
            <Scale className="h-3.5 w-3.5" aria-hidden />
          </button>
        ) : null}

        {quickViewEnabled ? (
          <div className={styles.quickView}>
            <button
              type="button"
              className={styles.quickViewBtn}
              aria-label={`Quick view ${product.name}`}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                handleQuickView();
              }}
            >
              <Eye className="h-3.5 w-3.5" aria-hidden />
              Quick View
            </button>
          </div>
        ) : null}
      </div>

      <div className={styles.body}>
        {product.brand?.name ? <p className={styles.brand}>{product.brand.name}</p> : null}

        <h3 className={styles.title}>
          <Link href={href} className={styles.titleLink}>
            {product.name}
          </Link>
        </h3>

        {rating != null && rating > 0 ? (
          <ProductRating rating={rating} reviewCount={product.reviewCount} />
        ) : null}

        <ProductPrice
          price={product.pricing?.sellingPrice ?? '0'}
          compareAtPrice={product.pricing?.compareAtPrice}
          discountPercent={discount}
        />

        <ProductDispatch
          eta={dispatchEta}
          freeDelivery={product.freeDelivery !== false && product.inStock !== false}
        />
      </div>

      <ProductCardActions
        onAddToCart={handleAddToCart}
        adding={isAdding}
        disabled={product.inStock === false}
      />
    </article>
  );
}
