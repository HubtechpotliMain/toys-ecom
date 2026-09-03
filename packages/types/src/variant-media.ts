import type { ProductMedia } from './pim';

/** Minimal media shape for variant resolution (PDP, cart, checkout). */
export interface VariantResolvableMedia {
  id: string;
  /** Underlying media asset. Stable across the product-level and variant-tagged rows. */
  assetId?: string | null;
  url?: string | null;
  alt?: string | null;
  sortOrder?: number;
  variantId?: string | null;
  role?: string;
}

function sortByOrder<T extends { sortOrder?: number; id: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.id.localeCompare(b.id));
}

const IMAGE_ROLES = new Set(['thumbnail', 'primary', 'gallery', 'lifestyle', 'hover', '360']);

function isDisplayableImage(m: VariantResolvableMedia): boolean {
  if (!m.url) return false;
  if (!m.role) return true;
  return IMAGE_ROLES.has(m.role) || !['video', 'manual_pdf', 'certificate'].includes(m.role);
}

/** Stable identity for a media row: prefer the underlying asset, then url, then row id. */
function mediaKey(m: VariantResolvableMedia): string {
  return m.assetId ?? m.url ?? m.id;
}

function dedupeByAsset<T extends VariantResolvableMedia>(items: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    const key = mediaKey(item);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

/**
 * Resolve gallery images for an exact variant.
 *
 * Data model: `product_media` holds one row per (asset, variant) pair. An asset
 * assigned to a variant keeps its product-level row (variantId null) AND gains a
 * variant-tagged row, so identity must be collapsed by assetId — never by array
 * position and never by row id alone.
 *
 * Resolution order (deterministic, never empty when any media exists):
 *   1. media tagged to this exact variant, followed by *shared* media — the
 *      product-level rows whose asset is not tagged to any variant (packaging,
 *      size chart, in-use shots that apply to every colour).
 *   2. shared media alone, when this variant has none of its own.
 *   3. every product-level row (legacy products that predate variant tagging).
 *   4. everything displayable — a last-resort guarantee that variant filtering
 *      can never blank the gallery.
 */
export function resolveMediaForVariant<T extends VariantResolvableMedia>(
  media: T[],
  variantId: string,
): T[] {
  const images = media.filter(isDisplayableImage);
  if (!images.length) return [];

  const taggedAssetKeys = new Set(images.filter((m) => m.variantId).map(mediaKey));

  const variantSpecific = images.filter((m) => m.variantId === variantId);
  // Shared = product-level rows for assets that no variant claims.
  const shared = images.filter((m) => !m.variantId && !taggedAssetKeys.has(mediaKey(m)));

  if (variantSpecific.length > 0) {
    return dedupeByAsset([...sortByOrder(variantSpecific), ...sortByOrder(shared)]);
  }
  if (shared.length > 0) return dedupeByAsset(sortByOrder(shared));

  const productLevel = images.filter((m) => !m.variantId);
  if (productLevel.length > 0) return dedupeByAsset(sortByOrder(productLevel));

  // Every asset belongs to some *other* variant and this variant has none.
  // Showing the full library beats showing an empty gallery.
  return dedupeByAsset(sortByOrder(images));
}

/** Pick best thumbnail URL for cart/checkout — exact variant first, then product-level. */
export function resolveVariantThumbnailUrl(
  media: ProductMedia[] | VariantResolvableMedia[],
  variantId: string,
): string | null {
  const resolved = resolveMediaForVariant(media, variantId);
  if (!resolved.length) return null;

  // The resolved gallery deliberately carries shared product media after the
  // variant's own shots. For a cart/checkout line the variant's own image is
  // the whole point, so it outranks a product-level `thumbnail` role.
  const variantOwned = resolved.filter((m) => m.variantId === variantId);
  const pick = (pool: typeof resolved) => {
    const byRole = (role: string) => pool.find((m) => m.role === role && m.url);
    return byRole('thumbnail')?.url ?? byRole('primary')?.url ?? pool.find((m) => m.url)?.url ?? null;
  };

  return pick(variantOwned) ?? pick(resolved);
}

/** Derive per-variant images from canonical product.media (read-only projection). */
export function deriveVariantImages(
  media: ProductMedia[],
  variantId: string,
): ProductMedia[] {
  return sortByOrder(
    media.filter((m) => m.variantId === variantId && m.url),
  ) as ProductMedia[];
}

export type VariantMediaAssignmentRow = {
  assetId: string;
  role: string;
  url?: string;
  sortOrder: number;
  variantId?: string | null;
  id?: string;
};

function isMediaAssigned(
  rows: VariantMediaAssignmentRow[],
  variantId: string | null,
  assetId: string,
): boolean {
  return rows.some((r) => r.assetId === assetId && (r.variantId ?? null) === variantId);
}

/** Toggle variant↔asset via separate product_media rows (full-set save semantics). */
export function toggleVariantMediaAssignment(
  rows: VariantMediaAssignmentRow[],
  assetId: string,
  variantId: string | null,
  checked: boolean,
): VariantMediaAssignmentRow[] {
  if (checked) {
    if (isMediaAssigned(rows, variantId, assetId)) return rows;
    const template = rows.find((r) => r.assetId === assetId);
    return [
      ...rows,
      {
        assetId,
        role: template?.role ?? 'gallery',
        url: template?.url,
        variantId,
        sortOrder: rows.length,
      },
    ];
  }
  return rows.filter((r) => !(r.assetId === assetId && (r.variantId ?? null) === variantId));
}
