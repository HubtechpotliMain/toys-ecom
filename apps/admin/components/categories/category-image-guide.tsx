'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';

/**
 * Image spec for category photos. One image feeds three places on the
 * storefront, each cropping it with `object-fit: cover`:
 *   - the round photo in the homepage "Shop by Category" row (centre square),
 *   - the 4:3 tiles on /categories,
 *   - the wide banner for the first tile on phones.
 * A full-bleed 4:3 image with the toys centred survives all three crops.
 * When `imageUrl` is given the guide previews those exact crops and checks
 * size and shape.
 */

const MIN_W = 1200;
const MIN_H = 900;
const TARGET_RATIO = 4 / 3;

const CROPS = [
  { label: 'Homepage circle', ratio: '1 / 1', round: true, note: 'Centre square, round' },
  { label: 'Category tile', ratio: '4 / 3', round: false, note: '/categories page' },
  { label: 'Phone banner', ratio: '16 / 9', round: false, note: 'First tile on phones' },
] as const;

interface Dimensions {
  width: number;
  height: number;
}

type Verdict = { level: 'ok' | 'warn' | 'bad'; text: string };

function check({ width, height }: Dimensions): Verdict[] {
  const out: Verdict[] = [];
  if (width < MIN_W || height < MIN_H) {
    out.push({
      level: width < 800 || height < 600 ? 'bad' : 'warn',
      text: `${width} × ${height} px is small — it will look soft on the large tiles. Use at least ${MIN_W} × ${MIN_H}.`,
    });
  } else {
    out.push({ level: 'ok', text: `${width} × ${height} px — sharp enough everywhere.` });
  }
  const ratio = width / height;
  if (Math.abs(ratio - TARGET_RATIO) / TARGET_RATIO > 0.12) {
    out.push({
      level: 'warn',
      text:
        ratio < TARGET_RATIO
          ? 'Taller than 4:3 — the top and bottom will be trimmed. Keep toys in the centre band.'
          : 'Wider than 4:3 — the left and right sides will be trimmed. Keep toys in the centre.',
    });
  } else {
    out.push({ level: 'ok', text: 'Shape is close to 4:3 — crops cleanly.' });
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

export function CategoryImageGuide({ imageUrl }: { imageUrl?: string | null }) {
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
        <p className="font-semibold">Image guide — category photo</p>
        <p className="text-xs text-muted-foreground">
          One photo is used in the round homepage row and on the /categories page. Follow this
          and it looks right everywhere.
        </p>
      </div>

      <div className="flex flex-col gap-4 sm:flex-row">
        <div
          className="relative aspect-[4/3] w-full max-w-[220px] shrink-0 rounded-lg border bg-amber-100"
          aria-hidden
        >
          {/* The homepage circle: the centre square of the photo */}
          <div className="absolute inset-y-[6%] left-1/2 aspect-square -translate-x-1/2 rounded-full border-2 border-dashed border-amber-600" />
          <span className="absolute inset-x-0 top-1 text-center text-[10px] font-medium text-amber-900/70">
            Colour reaches every edge
          </span>
          <span className="absolute inset-0 flex items-center justify-center text-[10px] font-semibold text-amber-900">
            Toys inside the circle
          </span>
        </div>

        <ul className="min-w-0 space-y-1.5 text-muted-foreground">
          <li>
            <strong className="text-foreground">Size:</strong> 1600 × 1200 px (4:3 landscape).
            Minimum {MIN_W} × {MIN_H}.
          </li>
          <li>
            <strong className="text-foreground">Format:</strong> JPG or WebP, under 400 KB.
          </li>
          <li>
            <strong className="text-foreground">Subject:</strong> the toys, large and centred,
            inside the dashed circle — about 60% of the image width. The homepage shows only
            that circle; its corners and the left and right edges are cut off.
          </li>
          <li>
            <strong className="text-foreground">Background:</strong> a clean, light colour or
            scene that fills the whole image — no white borders. The homepage circle adds a
            soft pastel behind it.
          </li>
          <li>
            <strong className="text-foreground">No text or logos</strong> in the image — the
            category name is added by the site.
          </li>
        </ul>
      </div>

      {imageUrl ? (
        <div className="space-y-3">
          <p className="font-medium">How this image will look</p>
          <div className="grid grid-cols-3 items-end gap-3">
            {CROPS.map((c) => (
              <figure key={c.label} className="m-0 min-w-0 space-y-1">
                <div
                  className={`w-full overflow-hidden border bg-muted ${
                    c.round ? 'rounded-full' : 'rounded-lg'
                  }`}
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
          {dims ? <Verdicts items={check(dims)} /> : null}
        </div>
      ) : null}

      <div className="grid gap-2 sm:grid-cols-2">
        <p className="flex items-start gap-2 text-xs text-muted-foreground">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          Toys large and centred on a clean background.
        </p>
        <p className="flex items-start gap-2 text-xs text-muted-foreground">
          <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          Small product floating in white space, or toys pushed to a corner.
        </p>
      </div>
    </div>
  );
}
