'use client';

import Link from 'next/link';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { ShoppingCart, Trash2, Eye } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Badge } from '@repo/ui/badge';
import { RatingStars } from '@repo/ui/rating-stars';
import { productCardHover } from '@repo/ui/motion';
import type { WishlistItem } from '@repo/types';
import { formatPrice, calculateDiscount } from '@/lib/format';
import { WishlistPriceDropBadge } from './WishlistPriceDropBadge';
import { isOptimizableImageHost } from '@/lib/image-utils';

interface WishlistCardProps {
  item: WishlistItem;
  onMoveToCart: () => void;
  onRemove: () => void;
}

export function WishlistCard({ item, onMoveToCart, onRemove }: WishlistCardProps) {
  const { card } = item;
  const discount = calculateDiscount(card.pricing.sellingPrice, card.pricing.compareAtPrice);

  return (
    <motion.article
      variants={productCardHover}
      initial="rest"
      whileHover="hover"
      className="group flex flex-col overflow-hidden rounded-friendly border bg-card shadow-soft transition-shadow hover:shadow-lift"
    >
      <Link href={`/products/${card.slug}`} className="relative block aspect-square bg-muted">
        {card.thumbnailUrl ? (
          <Image
            src={card.thumbnailUrl}
            alt={card.name}
            fill
            className="object-cover"
            sizes="(max-width:640px) 50vw, 25vw"
            unoptimized={!isOptimizableImageHost(card.thumbnailUrl)}
          />
        ) : (
          <div className="flex h-full items-center justify-center text-muted-foreground">No image</div>
        )}
        {discount != null && discount > 0 && (
          <Badge className="absolute left-2 top-2" variant="destructive">-{discount}%</Badge>
        )}
        {!card.inStock && (
          <Badge className="absolute right-2 top-2" variant="secondary">Out of stock</Badge>
        )}
        {item.lowStock && card.inStock && (
          <Badge className="absolute right-2 top-2 bg-sunrise-500">Low stock</Badge>
        )}
        <WishlistPriceDropBadge item={item} className="absolute bottom-2 left-2" />
      </Link>

      <div className="flex flex-1 flex-col gap-2 p-4">
        {card.brand?.name && <p className="text-xs text-muted-foreground">{card.brand.name}</p>}
        <Link href={`/products/${card.slug}`} className="font-medium leading-snug hover:text-primary">
          {card.name}
        </Link>
        {card.averageRating != null && card.reviewCount > 0 && (
          <div className="flex items-center gap-1">
            <RatingStars rating={card.averageRating} size="sm" />
            <span className="text-xs text-muted-foreground">({card.reviewCount})</span>
          </div>
        )}
        <div className="flex items-baseline gap-2">
          <span className="font-semibold text-primary">{formatPrice(card.pricing.sellingPrice)}</span>
          {card.pricing.compareAtPrice && (
            <span className="text-sm text-muted-foreground line-through">
              {formatPrice(card.pricing.compareAtPrice)}
            </span>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          Added {new Date(item.addedAt).toLocaleDateString('en-IN')}
        </p>
        <div className="mt-auto flex gap-2 pt-2">
          <Button size="sm" className="min-h-11 flex-1" disabled={!card.inStock} onClick={onMoveToCart}>
            <ShoppingCart className="mr-1 h-4 w-4" /> Move to cart
          </Button>
          <Button size="icon" variant="outline" className="min-h-11 min-w-11" asChild>
            <Link href={`/products/${card.slug}`} aria-label="Quick view">
              <Eye className="h-4 w-4" />
            </Link>
          </Button>
          <Button size="icon" variant="outline" className="min-h-11 min-w-11" onClick={onRemove} aria-label="Remove">
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </motion.article>
  );
}
