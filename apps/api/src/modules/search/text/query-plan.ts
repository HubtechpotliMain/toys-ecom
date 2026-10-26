import type { SearchFilters } from '../search.constants';
import { parseQueryIntent, stripGenericWords, type QueryIntent } from './search-intent';
import type { SpellCorrection, SpellCorrector } from './spell-corrector';

/**
 * Everything decided about a query before any engine is asked: what text to
 * match, which structured filters the words implied, and whether (and how
 * confidently) a spelling correction is available.
 */
export interface QueryPlan {
  /** The normalised query exactly as the shopper typed it. */
  query: string;
  /** Text sent to the engine: intent phrases and generic words removed. */
  text: string;
  intent: QueryIntent | null;
  /** Explicit filters, plus intent-derived ones the shopper did not override. */
  filters: SearchFilters;
  correction: SpellCorrection | null;
}

export function planQuery(
  query: string,
  explicit: SearchFilters,
  corrector: SpellCorrector | null,
): QueryPlan {
  const parsed = parseQueryIntent(query);
  const hasIntent = parsed.labels.length > 0;
  const filters: SearchFilters = { ...explicit };
  if (hasIntent) {
    // A price or age the shopper picked in the filter UI beats one read out of the words.
    if (filters.minPrice === undefined && parsed.minPrice !== undefined) filters.minPrice = parsed.minPrice;
    if (filters.maxPrice === undefined && parsed.maxPrice !== undefined) filters.maxPrice = parsed.maxPrice;
    if (parsed.ageMonths && filters.ageMin === undefined && filters.ageMax === undefined && !filters.ageSlug) {
      filters.ageMin = parsed.ageMonths.min;
      filters.ageMax = parsed.ageMonths.max;
    }
  }
  const text = parsed.text ? stripGenericWords(parsed.text) : '';
  const correction =
    corrector && text && !corrector.isKnownQuery(text) ? corrector.correct(text) : null;
  return {
    query,
    text,
    intent: hasIntent ? parsed : null,
    filters,
    correction: correction?.corrected ? correction : null,
  };
}

/**
 * The shopper's own query with only the misspelt words swapped, so the
 * "Showing results for …" line reads like what they typed ("barbie doll for
 * 5 year old"), not the stripped engine text ("barbie doll").
 */
export function applyCorrection(query: string, correction: SpellCorrection): string {
  let out = query;
  for (const { from, to } of correction.changes) {
    const re = new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegExp(from)}(?=$|[^\\p{L}\\p{N}])`, 'iu');
    out = out.replace(re, (_m, lead: string) => `${lead}${to}`);
  }
  return out;
}

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
