import type { ProductMedia } from './pim';

/** Minimal media shape for variant resolution (PDP, cart, checkout). */
export interface VariantResolvableMedia {
  id: string;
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

/**
 * Resolve gallery images for an exact variant.
 * 1. Exact variant media (variantId match)
 * 2. Product-level common media (variantId null)
 * 3. Legacy: all media when nothing is variant-tagged
 */
export function resolveMediaForVariant<T extends VariantResolvableMedia>(
  media: T[],
  variantId: string,
): T[] {
  const images = media.filter(isDisplayableImage);
  if (!images.length) return [];

  const hasVariantTagged = images.some((m) => m.variantId);
  const variantSpecific = images.filter((m) => m.variantId === variantId);
  if (variantSpecific.length > 0) return sortByOrder(variantSpecific);

  const productLevel = images.filter((m) => !m.variantId);
  if (productLevel.length > 0) return sortByOrder(productLevel);

  if (!hasVariantTagged) return sortByOrder(images);

  return [];
}

/** Pick best thumbnail URL for cart/checkout — exact variant first, then product-level. */
export function resolveVariantThumbnailUrl(
  media: ProductMedia[] | VariantResolvableMedia[],
  variantId: string,
): string | null {
  const resolved = resolveMediaForVariant(media, variantId);
  if (!resolved.length) return null;

  const byRole = (role: string) => resolved.find((m) => m.role === role && m.url);
  return (
    byRole('thumbnail')?.url ??
    byRole('primary')?.url ??
    resolved.find((m) => m.url)?.url ??
    null
  );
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
