'use client';

import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { Eye, Heart, ShoppingBag } from 'lucide-react';
import { Badge } from '../components/badge';
import { Card, CardContent } from '../components/card';
import { Button } from '../components/button';
import { RatingStars } from '../components/rating-stars';
import { cn } from '../lib/utils';
import { ImageFrame, type ImageFrameProps } from './image-frame';
import { productCardHover, productImageHover, wishlistHeart } from '../motion';

export interface ProductCardProps {
  href: string;
  name: string;
  price: string;
  comparePrice?: string | null;
  discountLabel?: string | null;
  brandName?: string | null;
  imageUrl?: string | null;
  featured?: boolean;
  rating?: number | null;
  stockStatus?: 'in_stock' | 'low_stock' | 'out_of_stock';
  showWishlist?: boolean;
  onWishlist?: () => void;
  onQuickAdd?: () => void;
  onQuickView?: () => void;
  className?: string;
  renderLink?: (props: { href: string; className?: string; children: ReactNode }) => ReactNode;
  renderImage?: ImageFrameProps['renderImage'];
}

const stockLabels = {
  in_stock: { text: 'In stock', className: 'bg-forest-500' },
  low_stock: { text: 'Low stock', className: 'bg-sunrise-500' },
  out_of_stock: { text: 'Out of stock', className: 'bg-ember-500' },
};

export function ProductCard({
  href,
  name,
  price,
  comparePrice,
  discountLabel,
  brandName,
  imageUrl,
  featured,
  rating,
  stockStatus,
  showWishlist = true,
  onWishlist,
  onQuickAdd,
  onQuickView,
  className,
  renderLink,
  renderImage,
}: ProductCardProps) {
  const link = renderLink ?? ((p) => <a href={p.href} className={p.className}>{p.children}</a>);

  return (
    <motion.div variants={productCardHover} initial="rest" whileHover="hover" className={cn('group', className)}>
      <Card className="overflow-hidden border-0 shadow-soft transition-shadow group-hover:shadow-lift rounded-friendly">
        {link({
          href,
          className: 'block',
          children: (
            <>
              <div className="relative">
                <motion.div variants={productImageHover} className="overflow-hidden">
                  <ImageFrame src={imageUrl} alt={name} renderImage={renderImage} />
                </motion.div>
                {discountLabel && (
                  <Badge className="absolute left-2 top-2 bg-ember-500" variant="destructive">
                    {discountLabel}
                  </Badge>
                )}
                {featured && (
                  <Badge className="absolute right-2 top-2 bg-wonder-500 text-white" variant="secondary">
                    Featured
                  </Badge>
                )}
                {stockStatus && stockStatus !== 'in_stock' && (
                  <Badge className={cn('absolute bottom-2 left-2', stockLabels[stockStatus].className)}>
                    {stockLabels[stockStatus].text}
                  </Badge>
                )}
                <div className="absolute bottom-2 right-2 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                  {onQuickView && (
                    <Button
                      type="button"
                      size="icon"
                      variant="secondary"
                      className="h-9 w-9 rounded-full shadow-soft"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        onQuickView();
                      }}
                      aria-label="Quick view"
                    >
                      <Eye className="h-4 w-4" />
                    </Button>
                  )}
                  {onQuickAdd && (
                    <Button
                      type="button"
                      size="icon"
                      variant="secondary"
                      className="h-9 w-9 rounded-full shadow-soft"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        onQuickAdd();
                      }}
                      aria-label="Quick add to cart"
                    >
                      <ShoppingBag className="h-4 w-4" />
                    </Button>
                  )}
                  {showWishlist && (
                    <motion.div whileTap={wishlistHeart.tap} transition={wishlistHeart.transition}>
                      <Button
                        type="button"
                        size="icon"
                        variant="secondary"
                        className="h-9 w-9 rounded-full shadow-soft"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          onWishlist?.();
                        }}
                        aria-label="Add to wishlist"
                      >
                        <Heart className="h-4 w-4" />
                      </Button>
                    </motion.div>
                  )}
                </div>
              </div>
              <CardContent className="p-comfort">
                {brandName && (
                  <p className="mb-1 text-label uppercase text-surface-ink-muted">{brandName}</p>
                )}
                <h3 className="text-product-name">{name}</h3>
                {rating != null && rating > 0 && <RatingStars rating={rating} className="mt-1.5" />}
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-price">{price}</span>
                  {comparePrice && <span className="text-price-compare">{comparePrice}</span>}
                </div>
              </CardContent>
            </>
          ),
        })}
      </Card>
    </motion.div>
  );
}
