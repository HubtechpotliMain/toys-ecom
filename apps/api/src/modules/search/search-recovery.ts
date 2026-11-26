import type { RetrievalResult } from './engines/product-retrieval.service';
import { relatedSuggestionsFor } from './text/curated-synonyms';
import { hinglishRelatedFor } from './text/hinglish-intent';
import type { QueryPlan } from './text/query-plan';
import { tokenize } from './text/search-normalize';

export type MatchingStrategy = 'all' | 'last' | 'frequency';
/** One engine round for a text, with the plan's filters and paging already bound. */
export type RunSearch = (text: string, matchingStrategy?: MatchingStrategy) => Promise<RetrievalResult>;

/** The closest things the shop does carry, for something it does not. The Hinglish list only applies with that pipeline on. */
export function relatedFor(text: string, hinglish: boolean): string[] {
  const curated = relatedSuggestionsFor(text);
  return curated.length || !hinglish ? curated : hinglishRelatedFor(text);
}

export interface Recovered {
  result: RetrievalResult;
  /** The results are for the corrected spelling. */
  corrected?: boolean;
  /** The results are for the age / budget filters alone; no word of the query was matched. */
  intentOnly?: boolean;
}

/**
 * Nothing matched every word. Rather than a dead end, find the closest
 * honest answer, in this order, and let the caller label it as partial:
 *
 * 1. Drop the words that cannot help: ones the catalogue vocabulary does
 *    not know, and bare numbers (`informativeText`). That works on both
 *    engines. If the words that are left still do not all appear together,
 *    Meilisearch's `frequency` strategy relaxes further. The old `last`
 *    strategy dropped the LAST word, and in Hinglish the product noun comes
 *    last ("xyz ke liye bandook"). `frequency` alone is not enough: it keeps
 *    rare words, so "stem toys 12" kept "12" and lost "stem".
 * 2. The same on the corrected spelling, when a correction exists that we
 *    are allowed to apply ("tedy ber" -> "teddy ber" -> teddies).
 * 3. The filters alone: an age or budget we understood, even if the one
 *    remaining word matched nothing.
 *
 * At most three extra engine calls (one per step), and only on a query
 * that would otherwise show nothing.
 */
export async function recoverFromZero(plan: QueryPlan, run: RunSearch, exact: boolean): Promise<Recovered | null> {
  // One engine call per spelling: the informative words, relaxed further
  // by the engine if even those do not all appear together.
  const relax = async (text: string, informative: string): Promise<RetrievalResult | null> => {
    const target = informative || text;
    if (target === text && tokenize(text).length < 2) return null;
    const partial = await run(target, 'frequency');
    return partial.total > 0 ? partial : null;
  };

  const c = plan.correction;
  const canCorrect = !!c?.corrected && !plan.correctionIsGuess && !exact;
  const viaCorrection = async (): Promise<Recovered | null> => {
    const result = await relax(c!.corrected!, plan.correctedKnownText);
    return result ? { result, corrected: true } : null;
  };
  // Not one word of what was typed is a catalogue word, and the corrected
  // spelling has some ("magnatic tiles" -> "magnetic tiles"): the engine's own
  // typo tolerance would find the same toys silently. Go through the
  // correction instead, so the page says what it read the word as.
  const correctionFirst = canCorrect && plan.correctionAddsKnownWord;
  if (correctionFirst) {
    const recovered = await viaCorrection();
    if (recovered) return recovered;
  }

  const direct = await relax(plan.text, plan.knownText);
  if (direct) return { result: direct };

  if (canCorrect && !correctionFirst) {
    const recovered = await viaCorrection();
    if (recovered) return recovered;
  }

  const f = plan.filters;
  const hasIntentFilter = !!plan.intent && (f.maxPrice !== undefined || f.minPrice !== undefined || f.ageMin !== undefined);
  if (plan.text && hasIntentFilter) {
    const byIntent = await run('');
    if (byIntent.total > 0) return { result: byIntent, intentOnly: true };
  }
  return null;
}

export interface BrowseCategory {
  slug: string;
  name: string;
  href: string;
  count: number;
}

/**
 * Somewhere to go when a search finds nothing at all: the shop's biggest
 * categories, with how many products each really has (the engine's own
 * counts for the whole catalogue). Empty on the fallback engine, which has
 * no counts: the page then leaves the block out rather than show guesses.
 */
export async function browseCategories(
  retrieval: { retrieve: (req: { text: string; filters: Record<string, never>; limit: number; offset: number; facets: boolean; prefixLastWord: boolean }) => Promise<RetrievalResult> },
  vocabulary: { taxonomy: () => Promise<{ bySlug: Map<string, { kind: string; name: string; href: string }> }> },
  cache: { get: <T>(type: string, id: string) => Promise<T | null>; set: (type: string, id: string, value: unknown, ttl?: number) => Promise<unknown> },
  limit = 8,
): Promise<BrowseCategory[]> {
  const cached = await cache.get<BrowseCategory[]>('browse', 'categories').catch(() => null);
  if (cached) return cached;
  const [all, taxonomy] = await Promise.all([
    retrieval.retrieve({ text: '', filters: {}, limit: 1, offset: 0, facets: true, prefixLastWord: false }),
    vocabulary.taxonomy(),
  ]);
  const list = Object.entries(all.categoryCounts)
    .map(([slug, count]) => {
      const t = taxonomy.bySlug.get(slug);
      return t && t.kind === 'category' && count > 0 ? { slug, name: t.name, href: t.href, count } : null;
    })
    .filter((v): v is BrowseCategory => v !== null)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, limit);
  if (list.length) await cache.set('browse', 'categories', list, 600).catch(() => undefined);
  return list;
}
