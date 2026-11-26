import type { AltGalleryOutput } from './alt-gallery.prompt';

/**
 * Server-side checks on a gallery answer, run before any draft is saved.
 * Pure: no I/O. A failed check produces a plain-English instruction that is
 * sent back to the model on the single retry.
 */
export const ALT_MIN = 20;
export const ALT_MAX = 150;

export type AltError =
  | 'too_short'
  | 'too_long'
  | 'same_as_name'
  | 'forbidden_prefix'
  | 'emoji'
  | 'html'
  | 'url'
  | 'price_or_offer'
  | 'stub_pattern'
  | 'all_caps'
  | 'hashtag'
  | 'duplicate'
  | 'missing';

/** Shown to the reviewer; never blocks a draft. */
export type AltWarning = 'check_claim' | 'decorative_main_image';

const FORBIDDEN_PREFIX = /^(an?\s+)?(image|photo|photograph|picture|pic)\s+(of|showing)\b|^product\s+(image|photo)\b/i;
const EMOJI = /\p{Extended_Pictographic}/u;
const HTML = /<\/?[a-z][^>]*>|&[a-z]+;|&#\d+;/i;
const URL_RE = /https?:\/\/|\bwww\.|\b[a-z0-9-]+\.(com|in|net|org|co)\b/i;
const PRICE_OR_OFFER =
  /₹|\brs\.?\s?\d|\binr\b|\bprice[ds]?\b|\boffers?\b|\bdiscount(ed)?\b|\bsale\b|\bbuy now\b|\bshop now\b|\bbest\b|\bcheap(est)?\b|\b\d+\s?% off\b|\bfree (delivery|shipping)\b|\bdeal\b|\bcod\b/i;
/** stub.adapter.ts wrote "<name> gallery photo 1 (ab12cd34)". */
export const STUB_PATTERN = /gallery photo \d+ \([0-9a-f]{6,}\)/i;
/** Safety, certification and material claims: allowed only when printed on the box, so a person checks them. */
const CLAIM = /\bnon[- ]?toxic\b|\bbpa[- ]?free\b|\bcertified\b|\bbis\b|\bisi\b|\bce mark|\bchild[- ]?safe\b|\bsafe for\b|\beco[- ]?friendly\b|\bwarranty\b|\bguarantee/i;

export const normAltKey = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
const normName = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Whitespace collapsed, wrapping quotes and a trailing full stop removed. */
export function cleanAlt(raw: string): string {
  return raw
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^["'“‘]+|["'”’]+$/g, '')
    .trim()
    .replace(/[.。]+$/, '')
    .trim();
}

function isAllCaps(s: string): boolean {
  const letters = s.replace(/[^A-Za-z]/g, '');
  return letters.length >= 12 && letters.replace(/[^A-Z]/g, '').length / letters.length > 0.7;
}

/** Errors for one non-decorative alt text, duplicates excluded. */
export function altErrors(alt: string, productName: string): AltError[] {
  const errors: AltError[] = [];
  if (!alt) return ['missing'];
  if (alt.length < ALT_MIN) errors.push('too_short');
  if (alt.length > ALT_MAX) errors.push('too_long');
  if (productName && normName(alt) === normName(productName)) errors.push('same_as_name');
  if (FORBIDDEN_PREFIX.test(alt)) errors.push('forbidden_prefix');
  if (EMOJI.test(alt)) errors.push('emoji');
  if (HTML.test(alt)) errors.push('html');
  if (URL_RE.test(alt)) errors.push('url');
  if (PRICE_OR_OFFER.test(alt)) errors.push('price_or_offer');
  if (STUB_PATTERN.test(alt)) errors.push('stub_pattern');
  if (isAllCaps(alt)) errors.push('all_caps');
  if (/#\w/.test(alt)) errors.push('hashtag');
  return errors;
}

const FIX_TEXT: Record<AltError, (id: string, alt: string) => string> = {
  too_short: (id, a) => `${id}: "${a}" is ${a.length} characters; write ${ALT_MIN}-${ALT_MAX} (aim for 60-125)`,
  too_long: (id, a) => `${id}: alt text is ${a.length} characters; keep it under ${ALT_MAX}`,
  same_as_name: (id) => `${id}: alt text only repeats the product name; say what this photo shows`,
  forbidden_prefix: (id) => `${id}: do not start with "Image of", "Photo of", "Picture of" or "Product image"`,
  emoji: (id) => `${id}: remove the emoji`,
  html: (id) => `${id}: remove HTML or entities`,
  url: (id) => `${id}: remove the web address`,
  price_or_offer: (id) => `${id}: remove price, offer or sales words (₹, price, offer, best, buy now, sale)`,
  stub_pattern: (id) => `${id}: write a real description, not a placeholder`,
  all_caps: (id) => `${id}: do not write in capital letters`,
  hashtag: (id) => `${id}: remove the hashtag`,
  duplicate: (id) => `${id}: same text as another photo of this product; say what is different about this photo`,
  missing: (id) => `${id}: missing alt text (or mark it decorative if it truly shows nothing)`,
};

export interface CheckedImage {
  imageId: string;
  alt: string;
  decorative: boolean;
  view: AltGalleryOutput['images'][number]['view'];
  confidence: AltGalleryOutput['images'][number]['confidence'];
  issues: AltGalleryOutput['images'][number]['issues'];
  note: string;
  errors: AltError[];
  warnings: AltWarning[];
}

export interface GalleryCheck {
  /** Every image passed. */
  ok: boolean;
  images: CheckedImage[];
  /** Sent ids the answer left out. */
  missingIds: string[];
  /** Ids the answer invented or repeated. */
  unexpectedIds: string[];
  fixInstructions: string[];
}

export function checkGallery(
  output: AltGalleryOutput,
  ctx: { productName: string; imageIds: string[]; mainImageId?: string; earlierAlts?: string[] },
): GalleryCheck {
  const wanted = new Set(ctx.imageIds);
  const seenIds = new Set<string>();
  const unexpectedIds: string[] = [];
  const images: CheckedImage[] = [];
  const textOwners = new Map<string, string>();
  for (const earlier of ctx.earlierAlts ?? []) if (earlier) textOwners.set(normAltKey(cleanAlt(earlier)), 'an earlier photo');

  for (const e of output.images) {
    const id = String(e.image_id).trim();
    if (!wanted.has(id) || seenIds.has(id)) {
      unexpectedIds.push(id);
      continue;
    }
    seenIds.add(id);
    const decorative = e.decorative === true;
    const alt = decorative ? '' : cleanAlt(e.alt_text);
    const errors = decorative ? [] : altErrors(alt, ctx.productName);
    const warnings: AltWarning[] = [];
    if (!decorative && CLAIM.test(alt)) warnings.push('check_claim');
    if (decorative && id === ctx.mainImageId) warnings.push('decorative_main_image');
    if (!decorative && alt) {
      const key = normAltKey(alt);
      if (textOwners.has(key)) errors.push('duplicate');
      else textOwners.set(key, id);
    }
    images.push({
      imageId: id,
      alt,
      decorative,
      view: e.view,
      confidence: e.confidence,
      issues: [...new Set(e.issues)],
      note: (e.note_for_reviewer ?? '').trim().slice(0, 300),
      errors,
      warnings,
    });
  }

  const missingIds = ctx.imageIds.filter((id) => !seenIds.has(id));
  const fixInstructions: string[] = [];
  for (const id of missingIds) fixInstructions.push(`${id}: no entry was returned; return exactly one entry for it`);
  for (const id of unexpectedIds) fixInstructions.push(`${id}: not one of the image_id values sent (or returned twice); remove it`);
  for (const img of images) for (const err of img.errors) fixInstructions.push(FIX_TEXT[err](img.imageId, img.alt));

  return {
    ok: missingIds.length === 0 && unexpectedIds.length === 0 && images.every((i) => i.errors.length === 0),
    images: images.sort((a, b) => ctx.imageIds.indexOf(a.imageId) - ctx.imageIds.indexOf(b.imageId)),
    missingIds,
    unexpectedIds,
    fixInstructions,
  };
}

/**
 * Merges a retry into the first answer: an image keeps the first answer when
 * it was already valid, otherwise takes the retry's version. What is still
 * invalid (or missing) after both becomes "needs manual".
 */
export function mergeRetry(first: GalleryCheck, retry: GalleryCheck | null, imageIds: string[]) {
  const pick = new Map<string, CheckedImage>();
  for (const img of first.images) if (img.errors.length === 0) pick.set(img.imageId, img);
  for (const img of retry?.images ?? []) {
    const prev = pick.get(img.imageId);
    if (!prev && img.errors.length === 0) pick.set(img.imageId, img);
  }
  // A retry can fix one photo by copying another: re-check duplicates across the merged set.
  const seen = new Map<string, string>();
  for (const id of imageIds) {
    const img = pick.get(id);
    if (!img || img.decorative) continue;
    const key = normAltKey(img.alt);
    if (seen.has(key)) pick.delete(id);
    else seen.set(key, id);
  }
  const lastTry = new Map<string, CheckedImage>();
  for (const img of [...first.images, ...(retry?.images ?? [])]) lastTry.set(img.imageId, img);
  const accepted: CheckedImage[] = [];
  const manual: Array<{ imageId: string; reason: string; lastAttempt: CheckedImage | null }> = [];
  for (const id of imageIds) {
    const ok = pick.get(id);
    if (ok) accepted.push(ok);
    else {
      const last = lastTry.get(id) ?? null;
      manual.push({ imageId: id, reason: last ? (last.errors.join(', ') || 'duplicate') : 'not returned by the model', lastAttempt: last });
    }
  }
  return { accepted, manual };
}
