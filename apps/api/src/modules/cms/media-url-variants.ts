import type { ImageVariantMap } from '@repo/types';

/**
 * Attach stored renditions to the image URLs inside a public CMS payload.
 *
 * Category tiles, age groups and banners store the URL of the original upload
 * only. Several of those originals are 2048x2048 RGBA PNGs of 1.7-2.5 MB
 * (measured live, 24 Nov 2026: 37 MB for the homepage's 18 category and
 * age-group tiles), yet the DAM already generated 320/640/1280px renditions of
 * each one at upload. This finds every such URL, and for each image field
 * `foo` that has renditions adds a sibling `fooVariants` map, e.g.
 * `imageUrl` -> `imageUrlVariants`, `image` -> `imageVariants`.
 *
 * Additive only: no existing field changes, so older storefront builds simply
 * ignore the new keys. The input is never mutated (payloads may be shared
 * cache entries); changed branches are copied.
 */

/** Only uploads to our own media bucket can have DAM renditions. */
const UPLOAD_URL = /^https:\/\/[^/\s]+\/uploads\/[^\s]+$/i;

function isImageKey(key: string): boolean {
  // Product cards already carry their renditions in `thumbnail`; repeating
  // them for every card would add ~30 KB to the homepage payload.
  if (key === 'thumbnailUrl') return false;
  return key === 'image' || key === 'logo' || /(?:Url|Image)$/.test(key);
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date);
}

/** Every distinct upload URL under an image-like key, depth-first. */
export function collectUploadUrls(value: unknown, out = new Set<string>(), depth = 0): Set<string> {
  if (depth > 12) return out;
  if (Array.isArray(value)) {
    for (const item of value) collectUploadUrls(item, out, depth + 1);
  } else if (isPlainObject(value)) {
    for (const [k, v] of Object.entries(value)) {
      if (typeof v === 'string') {
        if (isImageKey(k) && UPLOAD_URL.test(v)) out.add(v);
      } else if (v && typeof v === 'object') {
        collectUploadUrls(v, out, depth + 1);
      }
    }
  }
  return out;
}

export function attachUploadVariants<T>(value: T, variants: ReadonlyMap<string, ImageVariantMap>, depth = 0): T {
  if (variants.size === 0 || depth > 12) return value;
  if (Array.isArray(value)) {
    let changed = false;
    const next = value.map((item) => {
      const n = attachUploadVariants(item, variants, depth + 1);
      if (n !== item) changed = true;
      return n;
    });
    return (changed ? next : value) as T;
  }
  if (!isPlainObject(value)) return value;

  let copy: Record<string, unknown> | null = null;
  for (const [k, v] of Object.entries(value)) {
    if (typeof v === 'string') {
      const map = isImageKey(k) ? variants.get(v) : undefined;
      const sibling = `${k}Variants`;
      if (map && !(sibling in value)) {
        copy ??= { ...value };
        copy[sibling] = map;
      }
    } else if (v && typeof v === 'object') {
      const n = attachUploadVariants(v, variants, depth + 1);
      if (n !== v) {
        copy ??= { ...value };
        copy[k] = n;
      }
    }
  }
  return (copy ?? value) as T;
}
