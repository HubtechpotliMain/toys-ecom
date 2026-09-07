/**
 * Pure helpers for SKU / barcode uniqueness on variant update.
 * Application checks exclude the variant being updated; the DB unique
 * constraint remains the concurrency safety net.
 */

export function isUniqueFieldConflictForVariantUpdate(
  conflictVariantId: string | null | undefined,
  updatingVariantId: string,
): boolean {
  return Boolean(conflictVariantId && conflictVariantId !== updatingVariantId);
}
