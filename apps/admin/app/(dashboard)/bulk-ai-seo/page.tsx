'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { PageHeader } from '@/components/page-header';
import { AiProviderHint } from '@/components/ai/ai-provider-hint';
import { BulkSeoProducts } from '@/components/seo/bulk-seo-products';
import { BulkSeoReview } from '@/components/seo/bulk-seo-review';
import type { SeoCatalogPage } from '@/components/seo/bulk-seo-types';
import { aiApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@repo/ui/utils';

type Tab = 'products' | 'review';

export default function BulkAiSeoPage() {
  const [tab, setTab] = useState<Tab>('products');

  // Same query key as the products tab (published scope), so the counts are shared, not fetched twice.
  const counts = useQuery({
    queryKey: queryKeys.seo.bulkCatalog({ facets: true, productStatus: 'published' }),
    queryFn: async () => (await aiApi.seoCatalog({ facets: 1, limit: 1, productStatus: 'published' })).data as SeoCatalogPage,
    staleTime: 60_000,
    refetchInterval: (q) => ((q.state.data?.facets?.generating ?? 0) > 0 ? 5000 : 30_000),
  });
  const generating = counts.data?.facets?.generating ?? 0;
  const waiting = counts.data?.facets?.summary.draftPending ?? 0;

  return (
    <>
      <PageHeader
        title="Bulk AI SEO"
        actions={<AiProviderHint task="seo" />}
        description="Find products that need SEO, generate meta title and description drafts in bulk, then review and approve them. Nothing goes live until you approve it."
      />
      <p className="-mt-3 mb-4 text-sm">
        <Link href="/bulk-ai-seo/alt-text" className="text-primary hover:underline">
          Image alt text for every product photo →
        </Link>
      </p>

      <div role="tablist" className="mb-5 flex gap-1 border-b">
        <TabButton active={tab === 'products'} onClick={() => setTab('products')}>
          1. Choose products &amp; generate
          {generating > 0 && (
            <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-800">
              <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
              {generating} generating
            </span>
          )}
        </TabButton>
        <TabButton active={tab === 'review'} onClick={() => setTab('review')}>
          2. Review &amp; approve drafts
          {waiting > 0 && (
            <span className="ml-2 rounded-full bg-emerald-600 px-2 py-0.5 text-xs font-semibold text-white">{waiting} ready</span>
          )}
        </TabButton>
      </div>

      {tab === 'products' ? <BulkSeoProducts onOpenReview={() => setTab('review')} /> : <BulkSeoReview />}
    </>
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
        '-mb-px flex items-center border-b-2 px-4 py-2 text-sm font-medium transition-colors',
        active ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
      )}
    >
      {children}
    </button>
  );
}
