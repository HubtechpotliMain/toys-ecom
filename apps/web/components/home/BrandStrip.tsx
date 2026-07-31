'use client';

import type { Brand } from '@/lib/api-types';
import { TrustedBrandsJunction } from '@/components/home/TrustedBrandsJunction';

/** @deprecated Use TrustedBrandsJunction — kept as a thin adapter for any leftover imports. */
export function BrandStrip({ brands }: { brands: Brand[] }) {
  return <TrustedBrandsJunction data={null} fallbackBrands={brands} />;
}
