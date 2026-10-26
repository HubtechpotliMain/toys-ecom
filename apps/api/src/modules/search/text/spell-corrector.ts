import { isIdentifierLike, tokenize } from './search-normalize';

/**
 * Query spelling correction against the catalogue's own vocabulary.
 *
 * Meilisearch's typo tolerance already RETRIEVES "puzle" → puzzles; what it
 * cannot do is tell the shopper what it understood, fix a typo too far from
 * the word for its per-word budget, or repair words run together
 * ("hotwheels") or split apart. This does those three, and nothing else:
 *
 * - Vocabulary = words that actually occur in live product names, categories,
 *   brands, admin keywords and curated synonyms. It never suggests a word the
 *   store has no product for.
 * - Candidates are bounded: words of similar length only, edit distance 1 for
 *   short words and 2 for long ones, no correction of words under 4 letters,
 *   numbers or model codes ("x5", "1:24").
 * - The result carries a confidence the caller turns into either "Showing
 *   results for …" (high) or "Did you mean …?" (low).
 *
 * Pure and synchronous — built once from the catalogue and held in memory.
 */
export interface SpellCorrection {
  /** The corrected query, or null when nothing needed or could be corrected. */
  corrected: string | null;
  /** 0..1. ≥ HIGH_CONFIDENCE is safe to apply automatically. */
  confidence: number;
  /** Per-word changes, for logs and tests. */
  changes: Array<{ from: string; to: string; distance: number }>;
}

export const HIGH_CONFIDENCE = 0.75;
const MIN_WORD_LENGTH = 4;

export interface VocabularyEntry {
  word: string;
  /** How many documents use the word; product names are weighted higher by the builder. */
  weight: number;
}

/** Damerau-Levenshtein (optimal string alignment) with an early exit above `max`. */
export function editDistance(a: string, b: string, max: number): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const n = a.length;
  const m = b.length;
  let prev2: number[] = new Array(m + 1).fill(0);
  let prev: number[] = Array.from({ length: m + 1 }, (_, j) => j);
  for (let i = 1; i <= n; i++) {
    const cur: number[] = [i];
    let rowMin = i;
    for (let j = 1; j <= m; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        v = Math.min(v, prev2[j - 2]! + 1);
      }
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    prev2 = prev;
    prev = cur;
  }
  return prev[m]!;
}

function maxDistanceFor(word: string) {
  return word.length >= 7 ? 2 : 1;
}

export class SpellCorrector {
  private readonly words = new Map<string, number>();
  /** "hotwheels" → "hot wheels": phrases whose words are commonly run together. */
  private readonly joined = new Map<string, { phrase: string; weight: number }>();
  private readonly byLength = new Map<number, string[]>();

  constructor(entries: Iterable<VocabularyEntry>, phrases: Iterable<VocabularyEntry> = []) {
    for (const { word, weight } of entries) {
      const w = word.toLowerCase();
      if (w.length < 2 || isIdentifierLike(w) || /^\d+$/.test(w)) continue;
      this.words.set(w, (this.words.get(w) ?? 0) + weight);
    }
    for (const w of this.words.keys()) {
      const list = this.byLength.get(w.length) ?? [];
      list.push(w);
      this.byLength.set(w.length, list);
    }
    for (const { word: phrase, weight } of phrases) {
      const parts = tokenize(phrase);
      if (parts.length !== 2) continue;
      const key = parts.join('');
      const existing = this.joined.get(key);
      if (!existing || existing.weight < weight) this.joined.set(key, { phrase: parts.join(' '), weight });
    }
  }

  get size() {
    return this.words.size;
  }

  has(word: string) {
    return this.words.has(word.toLowerCase());
  }

  /** A catalogue word, or a plain plural/singular of one ("drones" → "drone"). */
  private isKnownWord(t: string) {
    return this.words.has(t) || (t.endsWith('s') && this.words.has(t.slice(0, -1))) || this.words.has(`${t}s`);
  }

  /** Is every correctable word of the query already a catalogue word? */
  isKnownQuery(query: string): boolean {
    return tokenize(query).every((t) => !this.isCorrectable(t) || this.isKnownWord(t));
  }

  private isCorrectable(token: string) {
    return token.length >= MIN_WORD_LENGTH && !isIdentifierLike(token) && !/^\d+$/.test(token);
  }

  /** Best single-word replacement, or null. */
  private bestWord(token: string): { to: string; distance: number; weight: number } | null {
    const max = maxDistanceFor(token);
    let best: { to: string; distance: number; weight: number } | null = null;
    for (let len = token.length - max; len <= token.length + max; len++) {
      for (const cand of this.byLength.get(len) ?? []) {
        const d = editDistance(token, cand, max);
        if (d > max) continue;
        const weight = this.words.get(cand) ?? 0;
        // Fewer edits first; among equals, the word the catalogue uses most;
        // then a shared first letter (people rarely mistype the first letter).
        if (
          !best ||
          d < best.distance ||
          (d === best.distance && weight > best.weight) ||
          (d === best.distance && weight === best.weight && cand[0] === token[0] && best.to[0] !== token[0])
        ) {
          best = { to: cand, distance: d, weight };
        }
      }
    }
    return best;
  }

  /** A run-together word ("hotwheels", "softtoy") → its two-word phrase. */
  private splitWord(token: string): { to: string; distance: number } | null {
    const exact = this.joined.get(token);
    if (exact) return { to: exact.phrase, distance: 0 };
    if (token.length < 6) return null;
    const max = maxDistanceFor(token);
    let best: { to: string; distance: number; weight: number } | null = null;
    for (const [key, { phrase, weight }] of this.joined) {
      const d = editDistance(token, key, max);
      if (d <= max && (!best || d < best.distance || (d === best.distance && weight > best.weight))) {
        best = { to: phrase, distance: d, weight };
      }
    }
    if (best) return best;
    // Two known words with no space between them.
    for (let i = 3; i <= token.length - 3; i++) {
      const left = token.slice(0, i);
      const right = token.slice(i);
      if (this.words.has(left) && this.words.has(right)) return { to: `${left} ${right}`, distance: 1 };
    }
    return null;
  }

  correct(query: string): SpellCorrection {
    const tokens = tokenize(query);
    const out: string[] = [];
    const changes: SpellCorrection['changes'] = [];
    let confidence = 1;

    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i]!;
      // Two words that belong together ("soft toy" typed "sof toy") are left
      // to the per-word pass; the reverse — one word that should be two —
      // is checked first because no per-word edit can insert a space.
      // A plural is not a misspelling; the engine's typo tolerance and the
      // taxonomy plural synonyms already match it.
      if (this.isKnownWord(t) || !this.isCorrectable(t)) {
        // "hot wheel s" style splits are rare; "walkie talky" is per-word.
        out.push(t);
        continue;
      }
      const split = this.splitWord(t);
      if (split) {
        out.push(split.to);
        changes.push({ from: t, to: split.to, distance: split.distance });
        confidence = Math.min(confidence, split.distance === 0 ? 0.95 : split.distance === 1 ? 0.85 : 0.7);
        continue;
      }
      const best = this.bestWord(t);
      if (!best) {
        out.push(t);
        confidence = Math.min(confidence, 0.3);
        continue;
      }
      out.push(best.to);
      changes.push({ from: t, to: best.to, distance: best.distance });
      // One edit on a word of 5+ letters is almost always the intended word; a
      // second edit, or a single edit on a 4-letter word (cart→car? card→car?)
      // is a guess worth asking about rather than applying.
      let c =
        best.distance === 1
          ? t.length >= 5
            ? 0.9
            : 0.7
          : best.weight >= 3 && t.length >= 8
            ? 0.78
            : 0.6;
      // A different FIRST letter is rarely a typo and often a different word
      // or brand: "iphone" is not a misspelling of "phone". Offer, never apply.
      if (best.to[0] !== t[0]) c = Math.min(c, 0.6);
      confidence = Math.min(confidence, c);
    }

    if (!changes.length) return { corrected: null, confidence: 0, changes };
    return { corrected: out.join(' '), confidence, changes };
  }
}
