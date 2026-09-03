/**
 * Ownership rules for the product wizard's form state.
 *
 * The wizard seeds its fields from the product query, but that query refetches
 * for several reasons the user never asked for — autosave invalidation, and
 * (before this was turned off) window refocus, which fires every time a native
 * <select> popup closes on Windows. Re-seeding on every refetch overwrote the
 * value the user had just picked, which is why Subcategory appeared to need a
 * second selection before it "stuck".
 */

export interface SeedDecisionInput {
  /** Product id the form was last seeded from, or null before the first seed. */
  hydratedProductId: string | null;
  /** Product id carried by the query result that just arrived. */
  serverProductId: string;
  /** True while the form holds edits that have not been persisted yet. */
  hasUnsavedEdits: boolean;
}

/**
 * Seed the form from server state only when it is safe to do so:
 *  - always for a product the form has not been seeded from yet;
 *  - on later refetches only while there is nothing unsaved to lose.
 */
export function shouldSeedFormFromServer({
  hydratedProductId,
  serverProductId,
  hasUnsavedEdits,
}: SeedDecisionInput): boolean {
  const firstSeed = hydratedProductId !== serverProductId;
  if (firstSeed) return true;
  return !hasUnsavedEdits;
}

/**
 * Whether the selected subcategory must be dropped because it does not belong
 * to the currently chosen category.
 *
 * `options === undefined` means the dependent list has not loaded yet — never
 * clear on a pending list, or changing category would wipe a selection the
 * user is in the middle of making.
 */
export function shouldClearSubcategory(
  options: ReadonlyArray<{ id: string }> | undefined,
  selectedSubcategoryId: string,
): boolean {
  if (!selectedSubcategoryId) return false;
  if (!options) return false;
  return !options.some((o) => o.id === selectedSubcategoryId);
}
