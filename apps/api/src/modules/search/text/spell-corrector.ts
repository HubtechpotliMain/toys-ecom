import { collapseDoubles, phoneticKey } from './phonetic-key';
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
 * With `sound` on (the Hinglish pipeline), three more things, all still
 * bounded by the catalogue's own words:
 * - A word typed with single letters where the catalogue doubles them
 *   ("tedy" for "teddy") is the same word: applied, not just offered.
 * - Three-letter words can be corrected, but only to a word one edit away
 *   that SOUNDS the same (`phoneticKey`) and that several products use.
 * - Words are read with their neighbours: when a candidate makes a phrase
 *   product names really contain ("teddy bear"), it wins and is applied.
 *
 * Pure and synchronous — built once from the catalogue and held in memory.
 */
export interface CorrectOptions {
  /** Sound-alike and phrase-aware correction. Off = exactly the earlier behaviour. */
  sound?: boolean;
  /** The last word is still being typed (the dropdown): never "correct" a short one. */
  typing?: boolean;
}

/** A sound-alike target for a 3-letter word must be used by at least two product names. */
const FREQUENT_WEIGHT = 6;
/** A correction target used by fewer than three product names is "rare". */
const RARE_WEIGHT = 9;
/** A phrase counts as real when at least this many product names contain it. */
const MIN_PAIR = 2;
const SHORT_WORD_LENGTH = 3;
/** A phrase is offered as a search suggestion when at least this many product names contain it. */
const MIN_PHRASE_PRODUCTS = 4;
/** …and the rarer of its two words appears in the phrase at least this often (share of its uses). */
const PHRASE_COHESION = 0.3;

interface Candidate {
  to: string;
  distance: number;
  weight: number;
  /** How many product names contain this word next to its neighbour; 0 = no phrase support. */
  pair?: number;
  /** Sounds the same as what was typed (`phoneticKey`). */
  sounds?: boolean;
}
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
  /** "teddy bear" → how many product names contain those two words side by side. */
  private readonly pairs = new Map<string, number>();
  /** For each word: the largest number of product names in which one same word comes right before it. */
  private readonly followsMost = new Map<string, number>();

  constructor(
    entries: Iterable<VocabularyEntry>,
    phrases: Iterable<VocabularyEntry> = [],
    pairs: Iterable<VocabularyEntry> = [],
  ) {
    for (const { word, weight } of pairs) this.pairs.set(word, (this.pairs.get(word) ?? 0) + weight);
    for (const [pair, count] of this.pairs) {
      const second = pair.split(' ')[1]!;
      if (count > (this.followsMost.get(second) ?? 0)) this.followsMost.set(second, count);
    }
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

  /**
   * Phrases product names really contain that continue what is being typed:
   * "ted" → "teddy bear", "remote c" → "remote control". Only two-word names
   * several products share, made of real words (no numbers, no "for" / "with"),
   * commonest first. Every one of them finds products by construction.
   */
  completePhrases(prefix: string, limit: number, skip: (word: string) => boolean = () => false): string[] {
    const p = prefix.trim().toLowerCase();
    if (p.length < 2 || limit <= 0) return [];
    const found: Array<{ phrase: string; count: number }> = [];
    // A word's weight is 3 per product name that uses it (plus a little for taxonomy): close enough to a count.
    const uses = (w: string) => Math.max(1, (this.words.get(w) ?? 0) / 3);
    for (const [phrase, count] of this.pairs) {
      if (count < MIN_PHRASE_PRODUCTS || !phrase.startsWith(p) || phrase === p) continue;
      const [a, b] = phrase.split(' ') as [string, string];
      if (a.length < 3 || b.length < 3 || /\d/.test(phrase) || skip(a) || skip(b)) continue;
      // The two words must belong together: the rarer one is mostly seen in
      // this phrase ("teddy bear"), not merely next to a common word ("doll soft").
      if (count / Math.min(uses(a), uses(b)) < PHRASE_COHESION) continue;
      // Not the tail of a longer name: "back car" is what is left of "pull back car".
      if ((this.followsMost.get(a) ?? 0) >= count && (this.followsMost.get(a) ?? 0) >= uses(a) * 0.6) continue;
      found.push({ phrase, count });
    }
    return found
      .sort((x, y) => y.count - x.count || x.phrase.localeCompare(y.phrase))
      .slice(0, limit)
      .map((f) => f.phrase);
  }

  has(word: string) {
    return this.words.has(word.toLowerCase());
  }

  /** A catalogue word, or a plain plural/singular of one ("drones" → "drone"). */
  private isKnownWord(t: string) {
    return this.words.has(t) || (t.endsWith('s') && this.words.has(t.slice(0, -1))) || this.words.has(`${t}s`);
  }

  /** Is every correctable word of the query already a catalogue word? */
  isKnownQuery(query: string, opts: CorrectOptions = {}): boolean {
    return tokenize(query).every((t) => !this.isCorrectable(t, opts.sound) || this.isKnownWord(t));
  }

  private isCorrectable(token: string, sound = false) {
    return token.length >= (sound ? SHORT_WORD_LENGTH : MIN_WORD_LENGTH) && !isIdentifierLike(token) && !/^\d+$/.test(token);
  }

  /** Every catalogue word this token could be a misspelling of. Three-letter tokens: sound-alikes only. */
  private candidates(token: string): Candidate[] {
    const short = token.length < MIN_WORD_LENGTH;
    const max = short ? 1 : maxDistanceFor(token);
    const key = phoneticKey(token);
    const out: Candidate[] = [];
    for (let len = token.length - max; len <= token.length + max; len++) {
      for (const cand of this.byLength.get(len) ?? []) {
        const d = editDistance(token, cand, max);
        if (d > max) continue;
        const weight = this.words.get(cand) ?? 0;
        const sounds = phoneticKey(cand) === key;
        if (short && (weight < FREQUENT_WEIGHT || !sounds)) continue;
        out.push({ to: cand, distance: d, weight, sounds });
      }
    }
    return out;
  }

  /** `bestWord`'s preference, plus one step: fewer edits, then a word that sounds the same ("blok": block, not book), then the commoner word, then a shared first letter. */
  private static prefer(token: string, a: Candidate, b: Candidate | null): boolean {
    if (!b) return true;
    if (a.distance !== b.distance) return a.distance < b.distance;
    if (!!a.sounds !== !!b.sounds) return !!a.sounds;
    if (a.weight !== b.weight) return a.weight > b.weight;
    return a.to[0] === token[0] && b.to[0] !== token[0];
  }

  /**
   * Best replacement given the words either side. A candidate that makes a
   * phrase product names really contain beats one that is merely closer.
   */
  private bestInContext(token: string, prev: string | undefined, next: string | undefined): Candidate | null {
    const cands = this.candidates(token);
    if (!cands.length) return null;
    // The word after may be misspelt too ("tedy ber"): judge the phrase with its likeliest reading.
    let nextWord = next;
    if (next !== undefined && !this.isKnownWord(next)) {
      let guess: Candidate | null = null;
      if (this.isCorrectable(next, true)) {
        for (const c of this.candidates(next)) if (SpellCorrector.prefer(next, c, guess)) guess = c;
      }
      nextWord = guess?.to;
    }
    let best: Candidate | null = null;
    for (const c of cands) {
      const before = prev ? (this.pairs.get(`${prev} ${c.to}`) ?? 0) : 0;
      const after = nextWord ? (this.pairs.get(`${c.to} ${nextWord}`) ?? 0) : 0;
      const seen = Math.max(before, after);
      const cand: Candidate = { ...c, pair: seen >= MIN_PAIR ? seen : 0 };
      if (!best || cand.pair! > best.pair! || (cand.pair === best.pair && SpellCorrector.prefer(token, cand, best))) best = cand;
    }
    return best;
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

  correct(query: string, opts: CorrectOptions = {}): SpellCorrection {
    const sound = opts.sound === true;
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
      const short = t.length < MIN_WORD_LENGTH;
      // A short last word in the dropdown is a word being typed, not a typo.
      const halfTyped = short && opts.typing === true && i === tokens.length - 1;
      if (this.isKnownWord(t) || !this.isCorrectable(t, sound) || halfTyped) {
        // "hot wheel s" style splits are rare; "walkie talky" is per-word.
        out.push(t);
        continue;
      }
      const split = short ? null : this.splitWord(t);
      if (split) {
        out.push(split.to);
        changes.push({ from: t, to: split.to, distance: split.distance });
        confidence = Math.min(confidence, split.distance === 0 ? 0.95 : split.distance === 1 ? 0.85 : 0.7);
        continue;
      }
      const best: Candidate | null = sound
        ? this.bestInContext(t, out[out.length - 1]?.split(' ').pop(), tokens[i + 1])
        : this.bestWord(t);
      if (!best) {
        out.push(t);
        // An unknown short word ("abc", "diy") says nothing about the rest of the query.
        if (!short) confidence = Math.min(confidence, 0.3);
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
      if (short) c = 0.6;
      if (sound) {
        // Only the doubling differs, one letter more or fewer ("tedy" / "teddy"): the same word, typed lazily.
        // (Not "baal" / "ball": same length means a different letter, which is a guess.)
        const doubling = t.length !== best.to.length && collapseDoubles(t) === collapseDoubles(best.to);
        if (!short && best.distance === 1 && doubling) c = Math.max(c, 0.85);
        // The neighbours agree ("teddy bear" is in product names): apply it.
        if (best.pair) c = Math.max(c, 0.9);
        // One edit away from a word only one or two products use, and it does
        // not even sound alike: that is more likely a different word than a
        // typo ("paani" is water, not a Pagani car). Ask, do not apply.
        if (!best.pair && !best.sounds && best.weight < RARE_WEIGHT) c = Math.min(c, 0.7);
      }
      // A different FIRST letter is rarely a typo and often a different word
      // or brand: "iphone" is not a misspelling of "phone". Offer, never apply.
      // The one exception: it sounds the same AND the phrase is in product
      // names ("remote kar": k and c are one sound, and "remote car" is real).
      const sameSoundInPhrase = sound && !!best.pair && !!best.sounds;
      if (best.to[0] !== t[0] && !sameSoundInPhrase) c = Math.min(c, 0.6);
      confidence = Math.min(confidence, c);
    }

    if (!changes.length) return { corrected: null, confidence: 0, changes };
    return { corrected: out.join(' '), confidence, changes };
  }
}
