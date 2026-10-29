const PLACEHOLDER_BRANDS = new Set([
  'generic',
  'unbranded',
  'no brand',
  'nobrand',
  'none',
  'n/a',
  'na',
  'null',
  'unknown',
  'other',
]);

/**
 * The brand name to publish to machines (Merchant feed, Product JSON-LD), or
 * null. Google's brand guidance is "only provide a brand if you're sure it's
 * correct"; a catalogue placeholder such as "Generic" (155 of 453 published
 * products) is a guess, not a brand, so it is withheld rather than advertised.
 */
export function publishableBrandName(name: string | null | undefined): string | null {
  const trimmed = (name ?? '').trim();
  if (!trimmed) return null;
  return PLACEHOLDER_BRANDS.has(trimmed.toLowerCase()) ? null : trimmed;
}
