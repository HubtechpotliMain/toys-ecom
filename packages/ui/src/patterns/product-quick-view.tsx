'use client';

import { Button } from '../components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../components/dialog';
import { RatingStars } from '../components/rating-stars';
import { ImageFrame } from './image-frame';

export interface ProductQuickViewProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  name: string;
  price: string;
  comparePrice?: string | null;
  imageUrl?: string | null;
  brandName?: string | null;
  rating?: number | null;
  description?: string | null;
  onAddToCart?: () => void;
  href?: string;
}

export function ProductQuickView({
  open,
  onOpenChange,
  name,
  price,
  comparePrice,
  imageUrl,
  brandName,
  rating,
  description,
  onAddToCart,
  href,
}: ProductQuickViewProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <div className="grid sm:grid-cols-2">
          <ImageFrame src={imageUrl} alt={name} aspectRatio="square" className="rounded-none sm:rounded-l-friendly" />
          <div className="flex flex-col p-comfort">
            <DialogHeader className="text-left">
              {brandName && <p className="text-label uppercase text-muted-foreground">{brandName}</p>}
              <DialogTitle className="text-heading-md">{name}</DialogTitle>
              {rating != null && rating > 0 && <RatingStars rating={rating} className="mt-2" />}
              <DialogDescription className="sr-only">Quick view for {name}</DialogDescription>
            </DialogHeader>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-price">{price}</span>
              {comparePrice && <span className="text-price-compare">{comparePrice}</span>}
            </div>
            {description && (
              <p className="mt-4 line-clamp-4 text-body-sm text-muted-foreground">{description}</p>
            )}
            <div className="mt-auto flex flex-col gap-2 pt-6">
              {onAddToCart && (
                <Button className="bg-joy-700 hover:bg-joy-600" onClick={onAddToCart}>
                  Add to cart
                </Button>
              )}
              {href && (
                <Button variant="outline" asChild>
                  <a href={href}>View full details</a>
                </Button>
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
