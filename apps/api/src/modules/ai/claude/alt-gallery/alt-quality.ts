import { ALT_MIN, STUB_PATTERN, normAltKey } from './alt-gallery.validate';

/**
 * Why an image's CURRENT alt text is not good enough. Used by the catalogue
 * list (alt status), the dry-run plan (what `only_missing_or_weak` picks) and
 * the read-only audit script. Pure.
 */
export type WeakReason = 'missing' | 'same_as_name' | 'filename_like' | 'too_short' | 'stub' | 'duplicate_in_product';
export type AltStatus = 'missing' | 'weak' | 'good';

const FILENAME_LIKE = [
  /\.(jpe?g|png|webp|gif|avif|heic|bmp|tiff?)\s*$/i,
  /^(img|dsc|dscn|dcim|pxl|mvimg|vid|screenshot|whatsapp image|image|photo|pic)[\s_-]*\d/i,
  /^[0-9a-f]{8,}$/i,
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i,
  // slug or file stem: no spaces, joined by - or _, contains a digit ("red-car-1", "kj_0042")
  /^(?=.*\d)[a-z0-9]+([_-][a-z0-9]+)+$/i,
];

export function isFilenameLike(alt: string): boolean {
  const a = alt.trim();
  return FILENAME_LIKE.some((re) => re.test(a));
}

const normName = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Reasons for one image, given every alt text in the same product's gallery. */
export function weakReasons(alt: string | null | undefined, productName: string, galleryAlts: Array<string | null | undefined>): WeakReason[] {
  const a = (alt ?? '').trim();
  if (!a) return ['missing'];
  const reasons: WeakReason[] = [];
  if (STUB_PATTERN.test(a)) reasons.push('stub');
  if (productName && normName(a) === normName(productName)) reasons.push('same_as_name');
  if (isFilenameLike(a)) reasons.push('filename_like');
  if (a.length < ALT_MIN) reasons.push('too_short');
  const key = normAltKey(a);
  if (galleryAlts.filter((g) => g && normAltKey(g) === key).length > 1) reasons.push('duplicate_in_product');
  return reasons;
}

export function altStatus(reasons: WeakReason[]): AltStatus {
  if (reasons.includes('missing')) return 'missing';
  return reasons.length ? 'weak' : 'good';
}

/** Status for a whole product: missing beats weak beats good. */
export function productAltStatus(perImage: AltStatus[]): AltStatus {
  if (perImage.includes('missing')) return 'missing';
  if (perImage.includes('weak')) return 'weak';
  return 'good';
}
