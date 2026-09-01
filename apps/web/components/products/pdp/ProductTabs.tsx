'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { PDPView } from '@repo/types';
import { cn } from '@/lib/utils';
import { formatAgeRange } from './utils';
import { pdpContentSections, pdpDefaultVariant } from '@/lib/product-view/adapters';

interface ProductTabsProps {
  product: PDPView;
}

const TABS = ['Overview', 'Features', 'Specs', 'Safety', 'Care'] as const;

export function ProductTabs({ product }: ProductTabsProps) {
  const [active, setActive] = useState<(typeof TABS)[number]>('Overview');
  const age = formatAgeRange(product.general.ageMin, product.general.ageMax);
  const sections = pdpContentSections(product);
  const defaultVariant = pdpDefaultVariant(product);
  const safetyWarning = product.compliance?.safetyWarning;
  const ageWarning =
    typeof product.compliance?.extra?.ageWarning === 'string'
      ? product.compliance.extra.ageWarning
      : null;
  const careLines = sections.careInstructions?.length
    ? sections.careInstructions
    : sections.care?.length
      ? sections.care
      : null;

  const content: Record<(typeof TABS)[number], React.ReactNode> = {
    Overview: (
      <div className="prose prose-sm max-w-none text-muted-foreground">
        {product.general.description ?? 'No description available.'}
      </div>
    ),
    Features: (
      <ul className="list-inside list-disc space-y-1 text-sm text-muted-foreground">
        {sections.highlights?.map((h) => (
          <li key={h.title}>
            <strong>{h.title}:</strong> {h.description}
          </li>
        )) ?? <li>See product description for features.</li>}
      </ul>
    ),
    Specs: (() => {
      const grouped = new Map<string, typeof product.specifications>();
      for (const s of product.specifications ?? []) {
        const key = s.group?.trim() || '';
        const list = grouped.get(key) ?? [];
        list.push(s);
        grouped.set(key, list);
      }
      const renderRow = (s: (typeof product.specifications)[number]) => (
        <div key={s.key} className="flex justify-between gap-4 border-b py-2 text-sm">
          <dt className="font-medium">{s.key}</dt>
          <dd className="text-muted-foreground">{s.value}</dd>
        </div>
      );
      const identityRows = (
        <>
          {defaultVariant?.sku ? (
            <div className="flex justify-between gap-4 border-b py-2 text-sm">
              <dt className="font-medium">SKU</dt>
              <dd className="text-muted-foreground">{defaultVariant.sku}</dd>
            </div>
          ) : null}
          {defaultVariant?.mpn ? (
            <div className="flex justify-between gap-4 border-b py-2 text-sm">
              <dt className="font-medium">MPN</dt>
              <dd className="text-muted-foreground">{defaultVariant.mpn}</dd>
            </div>
          ) : null}
          {product.pricing?.gstRate ? (
            <div className="flex justify-between gap-4 border-b py-2 text-sm">
              <dt className="font-medium">GST</dt>
              <dd className="text-muted-foreground">{product.pricing.gstRate}% (included in price)</dd>
            </div>
          ) : null}
          {age ? (
            <div className="flex justify-between gap-4 border-b py-2 text-sm">
              <dt className="font-medium">Recommended age</dt>
              <dd className="text-muted-foreground">{age}</dd>
            </div>
          ) : null}
        </>
      );
      if (grouped.size === 0) {
        return (
          <dl className="grid gap-2 sm:grid-cols-2">
            {identityRows}
          </dl>
        );
      }
      const ungrouped = grouped.get('') ?? [];
      const namedGroups = [...grouped.entries()].filter(([g]) => g);
      return (
        <div className="space-y-6">
          {namedGroups.map(([group, specs]) => (
            <div key={group}>
              <h3 className="mb-2 text-sm font-semibold">{group}</h3>
              <dl className="grid gap-2 sm:grid-cols-2">{specs.map(renderRow)}</dl>
            </div>
          ))}
          {ungrouped.length > 0 ? (
            <dl className="grid gap-2 sm:grid-cols-2">{ungrouped.map(renderRow)}</dl>
          ) : null}
          <dl className="grid gap-2 sm:grid-cols-2">{identityRows}</dl>
        </div>
      );
    })(),
    Safety: (
      <div className="space-y-2 text-sm text-muted-foreground">
        {safetyWarning || ageWarning ? (
          <>
            {safetyWarning ? <p>{safetyWarning}</p> : null}
            {ageWarning ? <p>{ageWarning}</p> : null}
          </>
        ) : (
          <p>
            Meets standard Indian toy safety requirements. Adult supervision recommended for young children.
          </p>
        )}
        {product.compliance?.bisNumber ? <p>BIS: {product.compliance.bisNumber}</p> : null}
        {product.compliance?.manufacturer ? <p>Manufacturer: {product.compliance.manufacturer}</p> : null}
        {product.compliance?.countryOfOrigin ? (
          <p>Country of origin: {product.compliance.countryOfOrigin}</p>
        ) : null}
        {product.compliance?.warranty ? <p>Warranty: {product.compliance.warranty}</p> : null}
      </div>
    ),
    Care: careLines ? (
      <ul className="list-inside list-disc space-y-1 text-sm text-muted-foreground">
        {careLines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    ) : (
      <p className="text-sm text-muted-foreground">
        Wipe clean with a damp cloth. Avoid harsh chemicals. Store in a dry place away from direct sunlight.
      </p>
    ),
  };

  return (
    <section className="space-y-4">
      <div className="hidden border-b border-surface-ink/10 md:flex">
        {TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActive(tab)}
            className={cn(
              'border-b-2 px-4 py-2 text-sm font-medium transition-colors',
              active === tab
                ? 'border-spark-500 text-surface-ink'
                : 'border-transparent text-surface-ink-muted hover:text-surface-ink',
            )}
          >
            {tab}
          </button>
        ))}
      </div>

      <div className="space-y-2 md:hidden">
        {TABS.map((tab) => (
          <details key={tab} className="border border-surface-ink/10" open={active === tab}>
            <summary
              className="flex cursor-pointer list-none items-center justify-between px-4 py-3 font-medium text-surface-ink"
              onClick={(e) => {
                e.preventDefault();
                setActive(tab);
              }}
            >
              {tab}
              <ChevronDown className="h-4 w-4 text-surface-ink-muted" />
            </summary>
            <div className="border-t border-surface-ink/10 px-4 py-3">{content[tab]}</div>
          </details>
        ))}
      </div>

      <div className="hidden py-2 md:block">{content[active]}</div>
    </section>
  );
}
