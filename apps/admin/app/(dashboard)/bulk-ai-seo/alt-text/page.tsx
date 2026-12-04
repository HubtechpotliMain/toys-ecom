'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { PageHeader } from '@/components/page-header';
import { AiProviderHint } from '@/components/ai/ai-provider-hint';
import { AltChooseProducts } from '@/components/alt-text/alt-choose-products';
import { AltReview } from '@/components/alt-text/alt-review';
import { AltQualityReport, AltSpendPanel } from '@/components/alt-text/alt-quality-and-spend';
import { altGalleryApi } from '@/lib/api/alt-gallery';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@repo/ui/utils';

type Tab = 'products' | 'review' | 'quality' | 'spend';

function AltTextPageInner() {
  const params = useSearchParams();
  const productId = params.get('productId') ?? undefined;
  const [tab, setTab] = useState<Tab>(productId || params.get('tab') === 'review' ? 'review' : 'products');
  const counts = useQuery({
    queryKey: queryKeys.ai.altGallery.review({ page: 1 }),
    queryFn: () => altGalleryApi.review({ page: 1 }),
    staleTime: 30_000,
  });
  const waiting = (counts.data?.totals.drafts ?? 0) + (counts.data?.totals.needsManual ?? 0);

  return (
    <>
      <PageHeader
        title="AI alt text"
        actions={<AiProviderHint task="alt_text" />}
        description="The AI looks at every product photo and drafts alt text for screen readers and Google Images. Review in pages of 25 products, approve, and only then does it go live."
      />
      <p className="-mt-3 mb-4 text-sm">
        <Link href="/bulk-ai-seo" className="text-primary hover:underline">
          ← Bulk AI SEO (meta titles and descriptions)
        </Link>
      </p>
      <div role="tablist" aria-label="Image alt text" className="mb-5 flex flex-wrap gap-1 border-b">
        <TabButton active={tab === 'products'} onClick={() => setTab('products')}>
          1. Choose products &amp; generate
        </TabButton>
        <TabButton active={tab === 'review'} onClick={() => setTab('review')}>
          2. Review &amp; approve
          {waiting > 0 && <span className="ml-2 rounded-full bg-emerald-600 px-2 py-0.5 text-xs font-semibold text-white">{waiting}</span>}
        </TabButton>
        <TabButton active={tab === 'quality'} onClick={() => setTab('quality')}>
          3. Image quality report
        </TabButton>
        <TabButton active={tab === 'spend'} onClick={() => setTab('spend')}>
          4. Spend
        </TabButton>
      </div>
      {tab === 'products' && <AltChooseProducts onOpenReview={() => setTab('review')} />}
      {tab === 'review' && <AltReview productId={productId} />}
      {tab === 'quality' && <AltQualityReport />}
      {tab === 'spend' && <AltSpendPanel />}
    </>
  );
}

export default function AltTextPage() {
  return (
    <Suspense fallback={null}>
      <AltTextPageInner />
    </Suspense>
  );
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      role="tab"
      type="button"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        '-mb-px flex items-center border-b-2 px-4 py-2 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        active ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
      )}
    >
      {children}
    </button>
  );
}
