import type { SearchFilters } from '../search.constants';
import { rewriteHindiScript } from './hindi-lexicon';
import { isHinglishFiller, parseHinglishIntent, rewriteHinglishWords, type HinglishIntent } from './hinglish-intent';
import { isGenericWord, parseQueryIntent, stripGenericWords } from './search-intent';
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
  /** Budget, age, occasion and gift intent read out of the words (occasion, audience and sort only with the Hinglish pipeline). */
  intent: HinglishIntent | null;
  /** Explicit filters, plus intent-derived ones the shopper did not override. */
  filters: SearchFilters;
  correction: SpellCorrection | null;
  /** The correction changes a word we only transliterated: it may be offered, never applied. */
  correctionIsGuess: boolean;
  /** `text` without the words that cannot help find a product (see `informativeText`). */
  knownText: string;
  /** The same for the corrected spelling; '' when there is no correction. */
  correctedKnownText: string;
  /** Not one word typed is a catalogue word, but the corrected spelling has one ("magnatic tiles"). */
  correctionAddsKnownWord: boolean;
  /** Whether the Hinglish pipeline (and its recall cascade) is on for this query. */
  hinglishV2: boolean;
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
  const hinglish = options.hinglishV2 === true;
  const parsed: HinglishIntent = hinglish ? parseHinglishIntent(query) : parseQueryIntent(query);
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
    // "sasta": cheapest first, unless the shopper already chose an order.
    if (parsed.sort && (!filters.sort || filters.sort === 'relevance')) filters.sort = parsed.sort;
  }
  let text = parsed.text ? stripGenericWords(parsed.text) : '';
  if (hinglish && text) {
    const words = text.split(' ').filter(Boolean);
    const isFiller = (w: string) => tokenize(w).every((t) => isGenericWord(t) || isHinglishFiller(t));
    const meaningful = words.filter((w) => !isFiller(w));
    // Size and politeness words go while a product word remains. When ONLY
    // filler is left and we understood an age, a budget or a gift, the
    // filters are the whole question ("5 saal ke bacche ke liye khilona"):
    // search by them, not for the word "khilona".
    if (meaningful.length > 0) text = rewriteHinglishWords(meaningful.join(' '));
    else if (hasIntent) text = '';
  }
  let correction =
    corrector && text && !corrector.isKnownQuery(text, { sound: hinglish })
      ? corrector.correct(text, { sound: hinglish, typing: options.typing })
      : null;
  // A word we only transliterated by rule is a guess at a spelling. Letting
  // the corrector "fix" a guess turned घड़ी (a watch) into "gadi" and showed
  // cars. Such a correction may be offered ("Did you mean"), never applied.
  let correctionIsGuess = false;
  if (correction?.corrected && rewrite) {
    const guessed = new Set(rewrite.words.filter((w) => w.kind === 'transliterated').flatMap((w) => tokenize(w.as)));
    if (correction.changes.some((c) => guessed.has(c.from.toLowerCase()))) {
      correctionIsGuess = true;
      correction = { ...correction, confidence: Math.min(correction.confidence, SUGGEST_ONLY) };
    }
  }
  return {
    correctionIsGuess,
    knownText: informativeText(text, corrector),
    correctedKnownText: correction?.corrected ? informativeText(correction.corrected, corrector) : '',
    correctionAddsKnownWord:
      !!corrector &&
      !!correction?.corrected &&
      !tokenize(text).some((t) => corrector.has(t)) &&
      tokenize(correction.corrected).some((t) => corrector.has(t)),
    hinglishV2: options.hinglishV2 === true,
    query: rawQuery,
    // With Hinglish words already read ("kichan" as kitchen), so "Showing
    // results for …" names what was searched, not a half-corrected mix.
    latin: hinglish ? rewriteHinglishWords(query) : query,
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
 * The words of a query worth keeping when not every word can be matched:
 * the ones the catalogue vocabulary knows, minus bare small numbers ("8",
 * "12"), which are almost never what the shopper is looking for but are rare
 * enough that an engine's own relaxation keeps them and drops the product
 * word ("stem toys 8+" kept "8" and lost "stem").
 *
 * Returns the text unchanged when every word qualifies, when none does (there
 * is nothing better to fall back on), or when there is no vocabulary.
 */
export function informativeText(text: string, corrector: SpellCorrector | null): string {
  if (!corrector) return text;
  const words = text.split(' ').filter(Boolean);
  const kept = words.filter((w) => {
    const tokens = tokenize(w);
    return tokens.length > 0 && tokens.every((t) => corrector.has(t) && !/^\d{1,3}$/.test(t));
  });
  return kept.length > 0 && kept.length < words.length ? kept.join(' ') : text;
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
