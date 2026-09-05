/**
 * Columns on `products` that no admin write may set directly.
 *
 * `PATCH/PUT admin/products/:id` accepts a free-form body and spreads it into
 * `UPDATE products` (legacy admin pages send many legitimate columns, so a
 * strict whitelist would break them). These are the columns that are either
 * identity, audit, or derived by the system — a request that set
 * `viewCount`, `averageRating` or `deletedAt` would otherwise be honoured.
 * Publishing state (`status`, `approvedAt`, `approvedBy`, `publishedAt`)
 * belongs to the PLM workflow endpoints, which enforce the transition rules.
 */
export const PROTECTED_PRODUCT_FIELDS = new Set([
  'id',
  'createdAt',
  'updatedAt',
  'deletedAt',
  'viewCount',
  'trendingScore',
  'popularityScore',
  'customerInterestScore',
  'averageRating',
  'reviewCount',
  'status',
  'approvedAt',
  'approvedBy',
  'publishedAt',
  'archivedAt',
]);

/** Returns a copy of `data` without protected fields and without `undefined` values. */
export function stripProtectedProductFields(data: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (PROTECTED_PRODUCT_FIELDS.has(key)) continue;
    if (value === undefined) continue;
    out[key] = value;
  }
  return out;
}
