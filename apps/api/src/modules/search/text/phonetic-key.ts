/**
 * How a word SOUNDS to someone typing English or Hinglish on a phone, as a
 * short key. Two spellings of one word get the same key:
 *
 *   tedy / teddy        gadi / gaadi        ber / bear
 *   banduk / bandook    chota / chhota      khilauna / khilona
 *
 * It is deliberately coarse (e and i sound alike here, so do o and u), so a
 * matching key is never enough on its own to change a shopper's word: the
 * spelling corrector only uses it together with an edit distance of one and
 * a word the catalogue really uses.
 *
 * Rules, in order: letters only; `chh` → `ch`, `ph` → `f`, `ck`/`q` → `k`,
 * hard `c` → `k`, `w` → `v`, `z` → `j`, `x` → `ks`; `au`/`ou` → `o`; a silent
 * final `e` (words of five letters or more) and a final `h` after a consonant
 * are dropped; every run of
 * vowels becomes one vowel class (a · e/i/y · o/u); doubled letters collapse.
 */
export function phoneticKey(word: string): string {
  let w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (w.length < 2) return w;
  w = w
    .replace(/chh/g, 'ch')
    .replace(/ph/g, 'f')
    .replace(/ck/g, 'k')
    .replace(/q/g, 'k')
    .replace(/c(?![hei])/g, 'k')
    .replace(/w/g, 'v')
    .replace(/z/g, 'j')
    .replace(/x/g, 'ks')
    .replace(/[ao]u/g, 'o');
  // "remote" / "remot": the last letter is not sounded. Only in longer words:
  // in a short one the final e IS the difference ("kit" / "kite", "car" / "care").
  if (word.length >= 5) w = w.replace(/([^aeiouy])e$/, '$1');
  if (w.length > 3) w = w.replace(/([^aeiouyscptkgdbj])h$/, '$1');
  // `y` is a vowel everywhere except at the start of the word ("yoyo").
  w = w[0] + w.slice(1).replace(/y/g, 'i');
  w = w.replace(/[aeiou]+/g, (run) => (run[0] === 'a' ? 'a' : run[0] === 'e' || run[0] === 'i' ? 'i' : 'u'));
  return w.replace(/(.)\1+/g, '$1');
}

/** "teddy" → "tedy", "gaadi" → "gadi": the same word once doubled letters are typed once. */
export function collapseDoubles(word: string): string {
  return word.toLowerCase().replace(/(.)\1+/g, '$1');
}
