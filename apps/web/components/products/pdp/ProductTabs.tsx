'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { ProductPagePayload } from '@repo/types';
import { cn } from '@/lib/utils';
import { formatAgeRange } from './utils';

interface ProductTabsProps {
  product: ProductPagePayload;
}

const TABS = ['Overview', 'Features', 'Specs', 'Safety', 'Care'] as const;

export function ProductTabs({ product }: ProductTabsProps) {
  const [active, setActive] = useState<(typeof TABS)[number]>('Overview');
  const age = formatAgeRange(product.ageMin, product.ageMax);
  const certs = product.safetyCertifications as string[] | null;

  const content: Record<(typeof TABS)[number], React.ReactNode> = {
    Overview: (
      <div className="prose prose-sm max-w-none text-muted-foreground">
        {product.description ?? 'No description available.'}
      </div>
    ),
    Features: (
      <ul className="list-inside list-disc space-y-1 text-sm text-muted-foreground">
        {product.pdpContent?.highlights?.map((h) => (
          <li key={h.title}><strong>{h.title}:</strong> {h.description}</li>
        )) ?? <li>See product description for features.</li>}
      </ul>
    ),
    Specs: (
      <dl className="grid gap-2 sm:grid-cols-2">
        {product.specifications.map((s) => (
          <div key={s.key} className="flex justify-between gap-4 border-b py-2 text-sm">
            <dt className="font-medium">{s.key}</dt>
            <dd className="text-muted-foreground">{s.value}</dd>
          </div>
        ))}
        {age && (
          <div className="flex justify-between gap-4 border-b py-2 text-sm">
            <dt className="font-medium">Recommended age</dt>
            <dd className="text-muted-foreground">{age}</dd>
          </div>
        )}
      </dl>
    ),
    Safety: (
      <div className="space-y-2 text-sm text-muted-foreground">
        {certs?.length ? (
          <ul className="list-inside list-disc">
            {certs.map((c) => <li key={c}>{c}</li>)}
          </ul>
        ) : (
          <p>Meets standard Indian toy safety requirements. Adult supervision recommended for young children.</p>
        )}
      </div>
    ),
    Care: (
      <p className="text-sm text-muted-foreground">
        Wipe clean with a damp cloth. Avoid harsh chemicals. Store in a dry place away from direct sunlight.
      </p>
    ),
  };

  return (
    <section className="space-y-4">
      <div className="hidden border-b md:flex">
        {TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActive(tab)}
            className={cn(
              'border-b-2 px-4 py-2 text-sm font-medium transition-colors',
              active === tab ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {tab}
          </button>
        ))}
      </div>

      <div className="md:hidden space-y-2">
        {TABS.map((tab) => (
          <details key={tab} className="rounded-lg border" open={active === tab}>
            <summary
              className="flex cursor-pointer list-none items-center justify-between px-4 py-3 font-medium"
              onClick={(e) => { e.preventDefault(); setActive(tab); }}
            >
              {tab}
              <ChevronDown className="h-4 w-4" />
            </summary>
            <div className="border-t px-4 py-3">{content[tab]}</div>
          </details>
        ))}
      </div>

      <div className="hidden md:block py-2">{content[active]}</div>
    </section>
  );
}
