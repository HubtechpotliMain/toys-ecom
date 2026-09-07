/**
 * Shared admin catalog list page size.
 *
 * Must stay ≤ the backend `clampLimit(..., ADMIN_COLLECTIONS_LIST_MAX)` on
 * `GET /admin/collections` (currently 200). Public `PaginationQueryDto` still
 * caps at 100 — do not reuse that DTO for admin pickers.
 */
export const ADMIN_CATALOG_LIST_LIMIT = 200;

export type AdminCollectionListItem = {
  id: string;
  name: string;
  slug?: string;
  productCount?: number;
  isActive?: boolean;
  rules?: Record<string, unknown> | null;
  description?: string | null;
  imageUrl?: string | null;
  collectionType?: string;
};

/**
 * Normalize `GET /admin/collections` payloads.
 * Backend returns a bare array; some older clients expected `{ items }`.
 * Never treat an error-shaped object as a list.
 */
export function normalizeAdminCollectionList(data: unknown): AdminCollectionListItem[] {
  if (Array.isArray(data)) {
    return data.filter(
      (row): row is AdminCollectionListItem =>
        !!row && typeof row === 'object' && typeof (row as AdminCollectionListItem).id === 'string',
    );
  }
  if (data && typeof data === 'object') {
    const items = (data as { items?: unknown }).items;
    if (Array.isArray(items)) return normalizeAdminCollectionList(items);
  }
  return [];
}

export function clampAdminListLimit(limit: number | undefined, fallback = 50): number {
  if (limit == null || !Number.isFinite(limit)) return fallback;
  const n = Math.floor(limit);
  if (n < 1) return fallback;
  return Math.min(n, ADMIN_CATALOG_LIST_LIMIT);
}
