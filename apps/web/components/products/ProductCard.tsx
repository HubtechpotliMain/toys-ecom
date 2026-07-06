'use client';

import Link from 'next/link';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { Badge } from '@repo/ui/badge';
import { Card, CardContent } from '@repo/ui/card';
import type { ProductListItem } from '@repo/types';
import { formatPrice, calculateDiscount } from '@/lib/format';

interface ProductCardProps {
  product: ProductListItem;
  priority?: boolean;
}

export function ProductCard({ product, priority = false }: ProductCardProps) {
  const discount = calculateDiscount(product.basePrice, product.compareAtPrice);

  return (
    <motion.div
      whileHover={{ y: -4 }}
      transition={{ duration: 0.2 }}
      className="group"
    >
      <Card className="overflow-hidden border-0 shadow-sm transition-shadow group-hover:shadow-md">
        <Link href={`/products/${product.slug}`} className="block">
          <div className="relative aspect-square overflow-hidden bg-muted">
            {product.imageUrl ? (
              <Image
                src={product.imageUrl}
                alt={product.name}
                fill
                sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                className="object-cover transition-transform duration-300 group-hover:scale-105"
                priority={priority}
              />
            ) : (
              <div className="flex h-full items-center justify-center text-muted-foreground">
                No image
              </div>
            )}
            {discount && (
              <Badge className="absolute left-2 top-2" variant="destructive">
                -{discount}%
              </Badge>
            )}
            {product.isFeatured && (
              <Badge className="absolute right-2 top-2" variant="secondary">
                Featured
              </Badge>
            )}
          </div>
          <CardContent className="p-3">
            {product.brandName && (
              <p className="mb-1 text-xs text-muted-foreground">{product.brandName}</p>
            )}
            <h3 className="line-clamp-2 text-sm font-medium leading-snug">{product.name}</h3>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="font-semibold text-primary">{formatPrice(product.basePrice)}</span>
              {product.compareAtPrice && (
                <span className="text-xs text-muted-foreground line-through">
                  {formatPrice(product.compareAtPrice)}
                </span>
              )}
            </div>
          </CardContent>
        </Link>
      </Card>
    </motion.div>
  );
}
