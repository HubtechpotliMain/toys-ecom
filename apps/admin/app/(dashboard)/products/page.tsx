'use client';

import { Suspense } from 'react';
import ProductsPageInner from './products-inner';

export default function ProductsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading products…</div>}>
      <ProductsPageInner />
    </Suspense>
  );
}
