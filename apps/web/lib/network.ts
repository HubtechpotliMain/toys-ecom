/**
 * Is it fair to spend the shopper's data on something they have not asked
 * for yet (fetching a page ahead, loading the next batch early)?
 * No on Save-Data or a 2G-class connection. Unknown (most browsers do not
 * report it) counts as yes.
 */
export function canPrefetch(): boolean {
  if (typeof navigator === 'undefined') return false;
  const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return !(c?.saveData || /(^|-)2g$/.test(c?.effectiveType ?? ''));
}
