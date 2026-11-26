/**
 * Hindi-script (Devanagari) helpers for search.
 *
 * The catalogue is written in English, so a Devanagari query has to be turned
 * into Latin letters before any engine sees it. Two layers do that:
 *   1. a reviewed dictionary (`hindi-lexicon.ts`) for the words shoppers
 *      actually use for toys, and
 *   2. this rule-based transliteration as the fallback for everything else,
 *      producing the spelling people type in Hinglish ("gaadi", "ladki").
 *
 * No library: the table is small, tested, and has no licence to track.
 */
const DEVANAGARI = /[ऀ-ॿ]/;
const NUKTA = '़';
const HALANT = '्';

export function hasDevanagari(text: string): boolean {
  return DEVANAGARI.test(text);
}

/**
 * One spelling per word for dictionary lookups: people type गाड़ी and गाडी,
 * चाँद and चांद, with or without joiners.
 */
export function hindiKey(word: string): string {
  return (
    word
      .normalize('NFC')
      .replace(/[‌‍]/g, '')
      // Punctuation stuck to the word ("रु.") is not part of it.
      .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu, '')
      .replace(new RegExp(NUKTA, 'g'), '')
      .replace(/ँ/g, 'ं')
      // A half nasal before a consonant is the same sound as the dot above: बन्दर = बंदर, चुम्बक = चुंबक.
      .replace(/[ङञणनम]्(?=[क-ह])/g, 'ं')
      .trim()
  );
}

const DEVANAGARI_DIGITS = '०१२३४५६७८९';

/** ५ -> 5. Ages and prices typed on a Hindi keyboard are still numbers. */
export function foldDevanagariDigits(text: string): string {
  return text.replace(/[०-९]/g, (d) => String(DEVANAGARI_DIGITS.indexOf(d)));
}

const CONSONANTS: Record<string, string> = {
  क: 'k', ख: 'kh', ग: 'g', घ: 'gh', ङ: 'n',
  च: 'ch', छ: 'chh', ज: 'j', झ: 'jh', ञ: 'n',
  ट: 't', ठ: 'th', ड: 'd', ढ: 'dh', ण: 'n',
  त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n',
  प: 'p', फ: 'ph', ब: 'b', भ: 'bh', म: 'm',
  य: 'y', र: 'r', ल: 'l', व: 'v', ळ: 'l',
  श: 'sh', ष: 'sh', स: 's', ह: 'h',
};
/** Consonant + nukta, where the sound differs from the plain letter. */
const NUKTA_CONSONANTS: Record<string, string> = { ज: 'z', फ: 'f', क: 'k', ख: 'kh', ग: 'g', ड: 'd', ढ: 'dh' };
const VOWELS: Record<string, string> = {
  अ: 'a', आ: 'aa', इ: 'i', ई: 'i', उ: 'u', ऊ: 'oo', ऋ: 'ri',
  ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au', ऑ: 'o', ऍ: 'e',
};
const MATRAS: Record<string, string> = {
  'ा': 'aa', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'oo', 'ृ': 'ri',
  'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o', 'ॅ': 'e',
};
const ANUSVARA = new Set(['ं', 'ँ']);
const VISARGA = 'ः';

interface Syllable {
  consonant: string;
  /** '' = none (halant or bare sign); 'a' with `inherent` = the unwritten vowel. */
  vowel: string;
  inherent: boolean;
  /** Nasal or aspirate written after the vowel. */
  tail: string;
}

function parseSyllables(word: string): Syllable[] {
  const out: Syllable[] = [];
  // NFC keeps a nukta consonant as letter + nukta (they are composition exclusions).
  const chars = [...word.normalize('NFC')];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i]!;
    const last = out[out.length - 1];
    if (CONSONANTS[ch]) {
      let latin = CONSONANTS[ch]!;
      if (chars[i + 1] === NUKTA) {
        latin = NUKTA_CONSONANTS[ch] ?? latin;
        i++;
      }
      out.push({ consonant: latin, vowel: 'a', inherent: true, tail: '' });
    } else if (VOWELS[ch]) {
      out.push({ consonant: '', vowel: VOWELS[ch]!, inherent: false, tail: '' });
    } else if (MATRAS[ch] && last) {
      last.vowel = MATRAS[ch]!;
      last.inherent = false;
    } else if (ch === HALANT && last) {
      last.vowel = '';
      last.inherent = false;
    } else if (ANUSVARA.has(ch) && last) {
      last.tail += 'n';
    } else if (ch === VISARGA && last) {
      last.tail += 'h';
    }
    // Anything else (joiners, danda, stray signs) carries no sound.
  }
  return out;
}

/**
 * Hindi does not pronounce every unwritten "a": कार is "kaar", लड़की is
 * "ladki". Drop it at the end of a word, and in the middle when the syllable
 * sits between two voiced ones (the common vowel-consonant-a-consonant-vowel
 * case). Good enough for a fallback; the dictionary carries the words that
 * matter.
 */
function dropSilentVowels(syllables: Syllable[]): void {
  const n = syllables.length;
  if (n < 2) return;
  const final = syllables[n - 1]!;
  if (final.inherent && !final.tail) final.vowel = '';
  // A long "a" at the end of a word is typed once in Hinglish: "gudiya", "khilona", not "gudiyaa".
  else if (final.vowel === 'aa' && !final.tail) final.vowel = 'a';
  for (let i = n - 2; i >= 1; i--) {
    const s = syllables[i]!;
    if (!s.inherent || s.tail) continue;
    const before = syllables[i - 1]!;
    const after = syllables[i + 1]!;
    if (before.vowel && after.vowel && after.consonant) s.vowel = '';
  }
}

/** Devanagari word -> the Latin spelling a Hinglish typist would use. Latin input is returned as is. */
export function transliterateDevanagari(word: string): string {
  if (!hasDevanagari(word)) return word;
  let out = '';
  // Mixed tokens ("RCकार") keep their Latin runs untouched.
  for (const run of word.match(/[ऀ-ॿ‌‍]+|[^ऀ-ॿ‌‍]+/g) ?? []) {
    if (!hasDevanagari(run)) {
      out += run;
      continue;
    }
    const syllables = parseSyllables(run);
    dropSilentVowels(syllables);
    for (let i = 0; i < syllables.length; i++) {
      const s = syllables[i]!;
      let tail = s.tail;
      // A nasal before p/b/m is written "m" in Latin ("lamba", not "lanba").
      if (tail === 'n' && /^[pbm]/.test(syllables[i + 1]?.consonant ?? '')) tail = 'm';
      out += s.consonant + s.vowel + tail;
    }
  }
  return out;
}
