import { ProductGridSkeleton } from '@/components/products/card';
import plpStyles from '@/components/category/category-plp.module.css';

/**
 * Route-level fallback — shown on first load and on sort/filter navigations.
 * Mirrors the live page shell so nothing shifts when real content lands.
 */
export default function CategoryLoading() {
  return (
    <div className={plpStyles.page}>
      <div className={plpStyles.inner}>
        <div className={plpStyles.crumbs}>
          <div className="h-4 w-40 animate-pulse rounded bg-surface-mist" />
        </div>

        <div className="mb-6 space-y-3">
          <div className="h-8 w-64 animate-pulse rounded bg-surface-mist sm:h-10 sm:w-96" />
          <div className="h-4 w-32 animate-pulse rounded bg-surface-mist" />
        </div>

        <div className="mb-3 h-11 w-full animate-pulse rounded-full bg-surface-mist sm:w-72" />

        <div className={plpStyles.gridWrap}>
          <ProductGridSkeleton count={12} />
        </div>
      </div>
    </div>
  );
}
