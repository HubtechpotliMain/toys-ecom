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

export function SummaryHealthRail({
  brandName,
  categoryName,
  priceLabel,
  variantCount,
  imageCount,
  seoScore,
  health,
  status,
  inventoryOk,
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
  inventoryOk?: boolean;
  onJump?: (step: WizardStepId) => void;
}) {
  const overall = Math.round(health?.overallScore ?? 0);
  const mediaOk = (health?.mediaScore ?? 0) >= 60 || (imageCount ?? 0) >= 4;
  const seoOk = (seoScore ?? health?.seoScore ?? 0) >= 70;
  const invOk = inventoryOk ?? false;

  return (
    <aside className="w-full shrink-0 xl:sticky xl:top-6 xl:w-[248px] xl:self-start">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-sm font-semibold">Product Summary</CardTitle>
            {status ? <Badge variant="secondary">{status}</Badge> : null}
          </div>
        </CardHeader>
        <CardContent className="space-y-4 text-xs">
          <div className="space-y-2">
            <Row label="Brand" value={brandName || '—'} />
            <Row label="Category" value={categoryName || '—'} />
            <Row label="Price" value={priceLabel || '—'} />
            <Row label="Images" value={imageCount != null ? String(imageCount) : '—'} />
            <Row label="Variants" value={variantCount != null ? String(variantCount) : '—'} />
          </div>

          <div className="border-t border-border pt-4">
            <p className="mb-2 text-sm font-semibold text-foreground">Ready to Publish</p>
            <p className="mb-3 text-2xl font-semibold tracking-tight">{overall}%</p>
            <ul className="space-y-2">
              <ReadyRow
                label="Media"
                ok={mediaOk}
                onClick={() => onJump?.('media')}
              />
              <ReadyRow label="SEO" ok={seoOk} onClick={() => onJump?.('seo')} />
              <ReadyRow
                label="Inventory"
                ok={invOk}
                onClick={() => onJump?.('inventory')}
              />
            </ul>
          </div>

          <details className="border-t border-border pt-3 text-xs">
            <summary className="cursor-pointer font-medium text-muted-foreground">Need help?</summary>
            <p className="mt-2 text-muted-foreground">
              Category is storefront taxonomy. Collections are merchandising rails. Product Type drives attribute
              sets.
            </p>
          </details>
        </CardContent>
      </Card>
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

function ReadyRow({ label, ok, onClick }: { label: string; ok: boolean; onClick: () => void }) {
  return (
    <li>
      <button
        type="button"
        className="flex w-full items-center gap-2 rounded px-1 py-0.5 text-left text-xs hover:bg-muted/60"
        onClick={onClick}
      >
        <span className={ok ? 'text-emerald-600' : 'text-amber-600'}>{ok ? '✓' : '⚠'}</span>
        <span>{label}</span>
      </button>
    </li>
  );
}
