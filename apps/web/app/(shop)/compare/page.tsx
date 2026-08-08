'use client';

import { PageHeader } from '@/components/common/PageHeader';
import {
  CompareDiffControls,
  CompareEmpty,
  CompareMobileAccordion,
  CompareTable,
  CompareWinnerBadges,
} from '@/components/compare';
import { useCompare } from '@/hooks/use-compare';
import { ProductGridSkeleton } from '@/components/products/card/ProductCardSkeleton';

export default function ComparePage() {
  const { products, isLoading, items, showDiffOnly, setShowDiffOnly, remove } = useCompare();

  if (isLoading && items.length > 0 && !products.length) {
    return <ProductGridSkeleton count={2} />;
  }

  if (!items.length) {
    return (
      <>
        <PageHeader title="Compare products" description="Side-by-side specs for up to 4 toys" />
        <CompareEmpty />
      </>
    );
  }

  return (
  <>
    <PageHeader title="Compare products" description={`${items.length} product${items.length !== 1 ? 's' : ''} selected`} />
    <div className="mb-6 space-y-4 print:space-y-2">
      <CompareDiffControls showDiffOnly={showDiffOnly} onToggle={setShowDiffOnly} />
      <CompareWinnerBadges products={products} />
    </div>
    <CompareTable products={products} showDiffOnly={showDiffOnly} onRemove={remove} />
    <CompareMobileAccordion products={products} showDiffOnly={showDiffOnly} />
  </>
  );
}
