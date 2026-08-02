'use client';

import { Badge } from '@repo/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import type { WizardStepId } from './wizard-config';

type Health = {
  overallScore?: number | null;
  seoScore?: number | null;
  mediaScore?: number | null;
  contentScore?: number | null;
  complianceScore?: number | null;
};

const HELP_ITEMS = [
  {
    q: 'Why is HSN required?',
    a: 'HSN codes are used for GST invoicing in India. Wrong HSN can block invoices and marketplace listings.',
  },
  {
    q: 'Why use Collections?',
    a: 'Collections power merchandising rails (Best Sellers, Gifts). They do not replace Category.',
  },
  {
    q: 'Product Type vs Category?',
    a: 'Category is the storefront taxonomy. Product Type drives attribute sets, templates, and catalog rules.',
  },
  {
    q: 'When should I create Variants?',
    a: 'When the same product sells in multiple options (color, size) with different SKU, price, or stock.',
  },
];

export function SummaryHealthRail({
  brandName,
  categoryName,
  priceLabel,
  variantCount,
  imageCount,
  seoScore,
  health,
  status,
  quickMode,
  onJump,
}: {
  brandName?: string;
  categoryName?: string;
  priceLabel?: string;
  variantCount?: number;
  imageCount?: number;
  seoScore?: number | null;
  health?: Health | null;
  status?: string;
  quickMode?: boolean;
  onJump?: (step: WizardStepId) => void;
}) {
  const overall = health?.overallScore ?? 0;
  const readiness = [
    { key: 'Customer Ready', ok: (health?.mediaScore ?? 0) >= 60 && (health?.contentScore ?? 0) >= 50, step: 'media' as WizardStepId },
    { key: 'SEO Ready', ok: (seoScore ?? health?.seoScore ?? 0) >= 70, step: 'seo' as WizardStepId },
    { key: 'Search Ready', ok: (health?.contentScore ?? 0) >= 50, step: 'basic' as WizardStepId },
    { key: 'Marketplace Ready', ok: (health?.complianceScore ?? 0) >= 50, step: 'compliance' as WizardStepId },
    { key: 'Compliance Ready', ok: (health?.complianceScore ?? 0) >= 70, step: 'compliance' as WizardStepId },
  ];

  const label =
    overall >= 90 ? 'Excellent' : overall >= 70 ? 'Good' : overall >= 40 ? 'Needs work' : 'Getting started';

  return (
    <aside className="sticky top-4 hidden w-[280px] shrink-0 space-y-3 xl:block">
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-sm font-semibold">Summary</CardTitle>
            {status ? <Badge variant="secondary">{status}</Badge> : null}
          </div>
        </CardHeader>
        <CardContent className="space-y-2 text-xs">
          <Row label="Brand" value={brandName || '—'} />
          <Row label="Category" value={categoryName || '—'} />
          <Row label="Price" value={priceLabel || '—'} />
          <Row label="Variants" value={variantCount != null ? String(variantCount) : '—'} />
          <Row label="Images" value={imageCount != null ? String(imageCount) : '—'} />
          <Row label="SEO" value={seoScore != null ? `${seoScore}%` : '—'} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Ready to Publish</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="text-center">
            <p className="text-3xl font-semibold tracking-tight">{overall}%</p>
            <p className="text-xs text-muted-foreground">{label}</p>
          </div>
          <ul className="space-y-1.5">
            {readiness.map((r) => (
              <li key={r.key}>
                <button
                  type="button"
                  className="flex w-full items-center gap-2 rounded px-1 py-0.5 text-left text-xs hover:bg-muted/60"
                  onClick={() => onJump?.(r.step)}
                >
                  <span className={r.ok ? 'text-emerald-600' : 'text-amber-600'}>{r.ok ? '✓' : '⚠'}</span>
                  <span>{r.key}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="space-y-1.5 border-t border-border pt-2">
            <Score label="SEO" value={health?.seoScore} />
            <Score label="Media" value={health?.mediaScore} />
            <Score label="Content" value={health?.contentScore} />
          </div>
        </CardContent>
      </Card>

      {!quickMode ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Need Help?</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {HELP_ITEMS.map((h) => (
              <details key={h.q} className="group text-xs">
                <summary className="cursor-pointer font-medium text-foreground">{h.q}</summary>
                <p className="mt-1 text-muted-foreground">{h.a}</p>
              </details>
            ))}
          </CardContent>
        </Card>
      ) : null}
    </aside>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-2">
      <span className="text-muted-foreground">{label}</span>
      <span className="truncate font-medium text-foreground">{value}</span>
    </div>
  );
}

function Score({ label, value }: { label: string; value?: number | null }) {
  const v = value ?? 0;
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-[10px]">
        <span className="text-muted-foreground">{label}</span>
        <span>{v}%</span>
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-muted">
        <div
          className={`h-full rounded-full ${v >= 85 ? 'bg-emerald-500' : v >= 60 ? 'bg-amber-500' : 'bg-red-400'}`}
          style={{ width: `${Math.min(100, v)}%` }}
        />
      </div>
    </div>
  );
}
