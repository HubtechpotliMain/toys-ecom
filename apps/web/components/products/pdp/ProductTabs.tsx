'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { PDPView } from '@repo/types';
import { cn } from '@/lib/utils';
import { formatAgeRange, PDP_BAND } from './utils';
import { pdpContentSections, pdpDefaultVariant } from '@/lib/product-view/adapters';

interface ProductTabsProps {
  product: PDPView;
}

const TABS = ['Overview', 'Features', 'Specifications', 'Safety', 'Care'] as const;
type Tab = (typeof TABS)[number];

function SpecRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-6 border-b border-surface-ink/8 py-2.5 text-sm">
      <dt className="text-surface-ink-muted">{label}</dt>
      <dd className="text-right font-medium text-surface-ink">{value}</dd>
    </div>
  );
}

/**
 * Product detail: tabs on desktop, accordion on mobile — one coherent section
 * either way, sharing a single `active` state so a width change never loses
 * the shopper's place.
 *
 * Every branch renders only what the product actually carries; nothing here
 * invents a specification, an age or a safety claim. The Safety tab absorbed
 * the standalone compliance block that used to repeat the same manufacturer,
 * importer, origin, BIS and warranty rows further down the page.
 */
export function ProductTabs({ product }: ProductTabsProps) {
  const [active, setActive] = useState<Tab>('Overview');
  const age = formatAgeRange(product.general.ageMin, product.general.ageMax);
  const sections = pdpContentSections(product);
  const defaultVariant = pdpDefaultVariant(product);
  const compliance = product.compliance;
  const safetyWarning = compliance?.safetyWarning;
  const ageWarning =
    typeof compliance?.extra?.ageWarning === 'string' ? compliance.extra.ageWarning : null;
  const careLines = sections.careInstructions?.length
    ? sections.careInstructions
    : sections.care?.length
      ? sections.care
      : null;

  const features = sections.highlights ?? [];

  const safetyRows = [
    { label: 'Manufacturer', value: compliance?.manufacturer ?? '' },
    { label: 'Importer', value: compliance?.importer ?? '' },
    { label: 'Country of origin', value: compliance?.countryOfOrigin ?? '' },
    { label: 'BIS certification', value: compliance?.bisNumber ?? '' },
    { label: 'Warranty', value: compliance?.warranty ?? '' },
    { label: 'Recommended age', value: age ?? '' },
  ].filter((r) => r.value);

  const identityRows = [
    ...(defaultVariant?.sku ? [{ label: 'SKU', value: defaultVariant.sku }] : []),
    ...(defaultVariant?.mpn ? [{ label: 'MPN', value: defaultVariant.mpn }] : []),
    ...(product.pricing?.gstRate
      ? [{ label: 'GST', value: `${product.pricing.gstRate}% (included in price)` }]
      : []),
    ...(age ? [{ label: 'Recommended age', value: age }] : []),
  ];

  const grouped = new Map<string, PDPView['specifications']>();
  for (const s of product.specifications ?? []) {
    const key = s.group?.trim() || '';
    const list = grouped.get(key) ?? [];
    list.push(s);
    grouped.set(key, list);
  }
  const ungrouped = grouped.get('') ?? [];
  const namedGroups = [...grouped.entries()].filter(([g]) => g);

  const content: Record<Tab, React.ReactNode> = {
    Overview: (
      <p className="max-w-prose whitespace-pre-line text-sm leading-relaxed text-surface-ink-muted">
        {product.general.description ?? 'No description has been published for this product yet.'}
      </p>
    ),

    Features: features.length ? (
      <ul className="grid max-w-4xl gap-x-10 gap-y-2 sm:grid-cols-2">
        {features.map((h) => (
          <li key={h.title} className="flex gap-2.5 text-sm leading-relaxed">
            <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-surface-ink/40" aria-hidden />
            <span>
              <span className="font-medium text-surface-ink">{h.title}</span>
              {h.description ? <span className="text-surface-ink-muted"> — {h.description}</span> : null}
            </span>
          </li>
        ))}
      </ul>
    ) : (
      <p className="text-sm text-surface-ink-muted">
        See the overview for this product&apos;s features.
      </p>
    ),

    Specifications:
      namedGroups.length || ungrouped.length || identityRows.length ? (
        <div className="max-w-3xl space-y-7">
          {namedGroups.map(([group, specs]) => (
            <div key={group}>
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-[0.08em] text-surface-ink-muted">
                {group}
              </h3>
              <dl>
                {specs.map((s) => (
                  <SpecRow key={s.key} label={s.key} value={String(s.value)} />
                ))}
              </dl>
            </div>
          ))}
          {ungrouped.length ? (
            <dl>
              {ungrouped.map((s) => (
                <SpecRow key={s.key} label={s.key} value={String(s.value)} />
              ))}
            </dl>
          ) : null}
          {identityRows.length ? (
            <dl>
              {identityRows.map((r) => (
                <SpecRow key={r.label} label={r.label} value={r.value} />
              ))}
            </dl>
          ) : null}
        </div>
      ) : (
        <p className="text-sm text-surface-ink-muted">
          Specifications for this product are not listed yet.
        </p>
      ),

    Safety: (
      <div className="max-w-3xl space-y-4">
        {safetyWarning ? (
          <p className="text-sm leading-relaxed text-surface-ink-muted">{safetyWarning}</p>
        ) : null}
        {ageWarning ? (
          <p className="text-sm leading-relaxed text-surface-ink-muted">{ageWarning}</p>
        ) : null}
        {safetyRows.length ? (
          <dl>
            {safetyRows.map((r) => (
              <SpecRow key={r.label} label={r.label} value={r.value} />
            ))}
          </dl>
        ) : null}
        {!safetyWarning && !ageWarning && !safetyRows.length ? (
          <p className="text-sm text-surface-ink-muted">
            No safety information has been published for this product.
          </p>
        ) : null}
      </div>
    ),

    Care: careLines ? (
      <ul className="max-w-prose space-y-1.5 text-sm leading-relaxed text-surface-ink-muted">
        {careLines.map((line) => (
          <li key={line} className="flex gap-2.5">
            <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-surface-ink/40" aria-hidden />
            <span>{line}</span>
          </li>
        ))}
      </ul>
    ) : (
      <p className="text-sm text-surface-ink-muted">
        No care instructions have been published for this product.
      </p>
    ),
  };

  return (
    <section className={cn(PDP_BAND, 'space-y-3 md:space-y-5')} aria-labelledby="product-details-heading">
      <h2 id="product-details-heading" className="font-display text-lg font-bold text-surface-ink md:text-xl">
        Product details
      </h2>

      {/* Desktop: tabs, with the arrow-key roving focus a tablist is expected
          to provide. */}
      <div className="hidden md:block">
        <div role="tablist" aria-label="Product details" className="flex border-b border-surface-ink/10">
          {TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              id={`tab-${tab}`}
              aria-selected={active === tab}
              aria-controls={`panel-${tab}`}
              tabIndex={active === tab ? 0 : -1}
              onClick={() => setActive(tab)}
              onKeyDown={(e) => {
                if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
                e.preventDefault();
                const i = TABS.indexOf(active);
                const next = TABS[(i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length]!;
                setActive(next);
                document.getElementById(`tab-${next}`)?.focus();
              }}
              className={cn(
                '-mb-px border-b-2 px-4 py-2.5 text-sm font-medium transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500 focus-visible:ring-offset-2',
                active === tab
                  ? 'border-spark-500 text-surface-ink'
                  : 'border-transparent text-surface-ink-muted hover:text-surface-ink',
              )}
            >
              {tab}
            </button>
          ))}
        </div>
        <div role="tabpanel" id={`panel-${active}`} aria-labelledby={`tab-${active}`} className="pt-6">
          {content[active]}
        </div>
      </div>

      {/* Mobile: accordion. Native `details` keeps it keyboard- and
          screen-reader-friendly without a bespoke disclosure widget, and
          several panels may stay open — on a phone that beats forcing a
          shopper to re-open Specifications after checking Safety. */}
      <div className="divide-y divide-surface-ink/10 border-y border-surface-ink/10 md:hidden">
        {TABS.map((tab) => (
          <details key={tab} className="group" open={tab === 'Overview'}>
            <summary className="flex cursor-pointer list-none items-center justify-between py-3.5 text-sm font-medium text-surface-ink">
              {tab}
              <ChevronDown
                className="h-4 w-4 shrink-0 text-surface-ink-muted transition-transform group-open:rotate-180"
                aria-hidden
              />
            </summary>
            <div className="pb-4">{content[tab]}</div>
          </details>
        ))}
      </div>
    </section>
  );
}
