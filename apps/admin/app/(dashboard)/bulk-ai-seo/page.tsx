'use client';

import { useState } from 'react';
import { PageHeader } from '@/components/page-header';
import { BulkSeoProducts } from '@/components/seo/bulk-seo-products';
import { BulkSeoReview } from '@/components/seo/bulk-seo-review';
import { cn } from '@repo/ui/utils';

type Tab = 'products' | 'review';

export default function BulkAiSeoPage() {
  const [tab, setTab] = useState<Tab>('products');

  return (
    <>
      <PageHeader
        title="Bulk AI SEO"
        description="Find products that need SEO, generate meta title and description drafts in bulk, then review and approve them. Nothing goes live until you approve it."
      />

      <div role="tablist" className="mb-5 flex gap-1 border-b">
        {(
          [
            ['products', '1. Choose products & generate'],
            ['review', '2. Review & approve drafts'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            role="tab"
            type="button"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cn(
              '-mb-px border-b-2 px-4 py-2 text-sm font-medium transition-colors',
              tab === id ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'products' ? <BulkSeoProducts onOpenReview={() => setTab('review')} /> : <BulkSeoReview />}
    </>
  );
}
