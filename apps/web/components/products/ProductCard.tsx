'use client';

import { memo } from 'react';
import { BoardingPassProductCard } from './card';

/**
 * Storefront ProductCard — V2 refined boarding-pass identity.
 *
 * Memoised: a listing appends batches of products, and a card whose props
 * did not change must not render again because 40 new cards arrived below it.
 * (`toProductCardProduct` keeps the `product` prop the same object.)
 */
export const ProductCard = memo(BoardingPassProductCard);
export type { ProductCardProps } from './card';
