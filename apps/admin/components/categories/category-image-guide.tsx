'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';

/**
 * Image spec for category tiles. The storefront crops every category photo
 * with `object-fit: cover`, so a full-bleed 4:3 image with the toys in the
 * centre never gets cut. When `imageUrl` is given the guide shows how that
 * exact image is cropped on each tile and checks size and shape.
 */

export type CategoryImageKind = 'standard' | 'featured';

interface Spec {
  title: string;
  intro: string;
  recommended: string;
  minW: number;
  minH: number;
  ratio: number;
  ratioName: string;
  boxAspect: string;
  /** Storefront tiles, with the aspect ratio each one crops the photo to. */
  crops: ReadonlyArray<{ label: string; ratio: string; note: string }>;
}

const SPECS: Record<CategoryImageKind, Spec> = {
  standard: {
    title: 'Image guide — category image',
    intro: 'Used on every category tile, and on phones and tablets for the first category.',
    recommended: '1600 × 1200 px (4:3 landscape)',
    minW: 1200,
    minH: 900,
    ratio: 4 / 3,
    ratioName: '4:3',
    boxAspect: '4 / 3',
    crops: [
      { label: 'Standard tile', ratio: '4 / 3', note: 'Desktop, tablet, phone' },
      { label: 'Featured · phone & tablet', ratio: '16 / 9', note: 'Full-width banner' },
    ],
  },
  featured: {
    title: 'Image guide — featured tile (desktop)',
    intro:
      'Optional. The first category is a large, almost square tile on desktop. Upload a square photo here for it; phones and tablets keep using the normal category image.',
    recommended: '1600 × 1600 px (1:1 square)',
    minW: 1200,
    minH: 1200,
    ratio: 1,
    ratioName: '1:1',
    boxAspect: '1 / 1',
    crops: [
      { label: 'Featured · desktop', ratio: '1 / 1', note: 'Large tile' },
      { label: 'Featured · small laptop', ratio: '31 / 30', note: 'Almost square' },
    ],
  },
};

interface Dimensions {
  width: number;
  height: number;
}

type Verdict = { level: 'ok' | 'warn' | 'bad'; text: string };

function check({ width, height }: Dimensions, spec: Spec): Verdict[] {
  const out: Verdict[] = [];
  if (width < spec.minW || height < spec.minH) {
    out.push({
      level: width < 800 || height < 600 ? 'bad' : 'warn',
      text: `${width} × ${height} px is small — it will look soft. Use at least ${spec.minW} × ${spec.minH}.`,
    });
  } else {
    out.push({ level: 'ok', text: `${width} × ${height} px — sharp enough.` });
  }
  const ratio = width / height;
  if (Math.abs(ratio - spec.ratio) / spec.ratio > 0.12) {
    out.push({
      level: 'warn',
      text:
        ratio < spec.ratio
          ? `Taller than ${spec.ratioName} — the top and bottom will be trimmed. Keep toys in the centre band.`
          : `Wider than ${spec.ratioName} — the left and right sides will be trimmed. Keep toys in the centre.`,
    });
  } else {
    out.push({ level: 'ok', text: `Shape is close to ${spec.ratioName} — crops cleanly.` });
  }
  return out;
}

function Verdicts({ items }: { items: Verdict[] }) {
  return (
    <ul className="space-y-1.5" aria-live="polite">
      {items.map((v) => (
        <li key={v.text} className="flex items-start gap-2 text-xs">
          {v.level === 'ok' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          ) : v.level === 'warn' ? (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          ) : (
            <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          )}
          <span className="text-muted-foreground">{v.text}</span>
        </li>
      ))}
    </ul>
  );
}

export function CategoryImageGuide({
  imageUrl,
  kind = 'standard',
}: {
  imageUrl?: string | null;
  kind?: CategoryImageKind;
}) {
  const spec = SPECS[kind];
  const [dims, setDims] = useState<Dimensions | null>(null);

  useEffect(() => {
    setDims(null);
    if (!imageUrl) return;
    let cancelled = false;
    const img = new window.Image();
    img.onload = () => {
      if (!cancelled) setDims({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.src = imageUrl;
    return () => {
      cancelled = true;
    };
  }, [imageUrl]);

  return (
    <div className="space-y-4 rounded-xl border bg-muted/40 p-4 text-sm">
      <div>
        <p className="font-semibold">{spec.title}</p>
        <p className="text-xs text-muted-foreground">{spec.intro}</p>
      </div>

      <div className="flex flex-col gap-4 sm:flex-row">
        <div
          className="relative w-full max-w-[220px] shrink-0 rounded-lg border bg-amber-100"
          style={{ aspectRatio: spec.boxAspect }}
          aria-hidden
        >
          {/* Centre safe zone: ~70% of width and height */}
          <div className="absolute inset-[15%] rounded-md border-2 border-dashed border-amber-600" />
          <span className="absolute inset-x-0 top-1 text-center text-[10px] font-medium text-amber-900/70">
            Colour reaches every edge
          </span>
          <span className="absolute inset-0 flex items-center justify-center text-[10px] font-semibold text-amber-900">
            Toys inside the box
          </span>
        </div>

        <ul className="min-w-0 space-y-1.5 text-muted-foreground">
          <li>
            <strong className="text-foreground">Size:</strong> {spec.recommended}. Minimum{' '}
            {spec.minW} × {spec.minH}.
          </li>
          <li>
            <strong className="text-foreground">Format:</strong> JPG or WebP, under 400 KB.
          </li>
          <li>
            <strong className="text-foreground">Background:</strong> a coloured or scene
            background that fills the whole image — no white borders. A soft colour tint per
            category (yellow, pink, blue…) looks best.
          </li>
          <li>
            <strong className="text-foreground">Safe zone:</strong> keep every toy inside the
            centre 70% (dashed box); the edges are trimmed on some tiles.
          </li>
          <li>
            <strong className="text-foreground">No text or logos</strong> in the image — the
            category name is added by the site.
          </li>
          {kind === 'standard' ? (
            <li>
              <strong className="text-foreground">First category:</strong> shown as the large
              featured tile. Upload an extra square photo for its desktop size in the homepage
              settings.
            </li>
          ) : null}
        </ul>
      </div>

      {imageUrl ? (
        <div className="space-y-3">
          <p className="font-medium">How this image will look</p>
          <div className="grid grid-cols-3 items-end gap-3">
            {spec.crops.map((c) => (
              <figure key={c.label} className="m-0 min-w-0 space-y-1">
                <div
                  className="w-full overflow-hidden rounded-lg border bg-muted"
                  style={{ aspectRatio: c.ratio }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={imageUrl} alt="" className="h-full w-full object-cover" />
                </div>
                <figcaption className="text-[11px] leading-tight text-muted-foreground">
                  <span className="font-medium text-foreground">{c.label}</span>
                  <br />
                  {c.note}
                </figcaption>
              </figure>
            ))}
          </div>
          {dims ? <Verdicts items={check(dims, spec)} /> : null}
        </div>
      ) : null}

      <div className="grid gap-2 sm:grid-cols-2">
        <p className="flex items-start gap-2 text-xs text-muted-foreground">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          Edge-to-edge colourful scene, toys centred.
        </p>
        <p className="flex items-start gap-2 text-xs text-muted-foreground">
          <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          Product on plain white with a wide margin, or toys pushed to a corner.
        </p>
      </div>
    </div>
  );
}
