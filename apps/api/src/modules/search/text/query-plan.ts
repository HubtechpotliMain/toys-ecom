import type { SearchFilters } from '../search.constants';
import { rewriteHindiScript } from './hindi-lexicon';
import { parseQueryIntent, stripGenericWords, type QueryIntent } from './search-intent';
import { tokenize } from './search-normalize';
import { HIGH_CONFIDENCE, type SpellCorrection, type SpellCorrector } from './spell-corrector';

/**
 * Everything decided about a query before any engine is asked: what text to
 * match, which structured filters the words implied, and whether (and how
 * confidently) a spelling correction is available.
 */
export interface QueryPlan {
  /** The normalised query exactly as the shopper typed it (any script). */
  query: string;
  /**
   * The same query in Latin letters. Equal to `query` unless it held
   * Hindi-script words and the Hinglish pipeline is on. Everything after this
   * point (intent, spelling, the engine) reads this, never `query`.
   */
  latin: string;
  /** What the Hindi-script words were read as, for "Showing results for …"; null when nothing was rewritten. */
  understood: { from: string; as: string } | null;
  /** Text sent to the engine: intent phrases and generic words removed. */
  text: string;
  intent: QueryIntent | null;
  /** Explicit filters, plus intent-derived ones the shopper did not override. */
  filters: SearchFilters;
  correction: SpellCorrection | null;
}

export interface PlanOptions {
  /** `SEARCH_HINGLISH_V2`: read Hindi script, Hinglish intent and vocabulary. Off = the pre-Nov-2026 pipeline. */
  hinglishV2?: boolean;
  /** The dropdown: the last word may be half-typed, so a Hindi prefix is completed from the dictionary. */
  typing?: boolean;
}

/** Just under "apply automatically": such a correction is offered, never applied. */
const SUGGEST_ONLY = HIGH_CONFIDENCE - 0.01;

export function planQuery(
  rawQuery: string,
  explicit: SearchFilters,
  corrector: SpellCorrector | null,
  options: PlanOptions = {},
): QueryPlan {
  const rewrite = options.hinglishV2 ? rewriteHindiScript(rawQuery, { completeLastWord: options.typing }) : null;
  const query = rewrite?.text ?? rawQuery;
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
  let correction =
    corrector && text && !corrector.isKnownQuery(text) ? corrector.correct(text) : null;
  // A word we only transliterated by rule is a guess at a spelling. Letting
  // the corrector "fix" a guess turned घड़ी (a watch) into "gadi" and showed
  // cars. Such a correction may be offered ("Did you mean"), never applied.
  if (correction?.corrected && rewrite) {
    const guessed = new Set(rewrite.words.filter((w) => w.kind === 'transliterated').flatMap((w) => tokenize(w.as)));
    if (correction.changes.some((c) => guessed.has(c.from.toLowerCase()))) {
      correction = { ...correction, confidence: Math.min(correction.confidence, SUGGEST_ONLY) };
    }
  }
  return {
    query: rawQuery,
    latin: query,
    // Shown to the shopper as "Showing results for car (गाड़ी)": the words
    // actually searched when there are any, otherwise the whole reading.
    understood: rewrite?.words.length ? { from: rawQuery, as: text || query } : null,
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
