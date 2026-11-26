/**
 * Splitting text for display must not cut through a letter. In Indian scripts
 * one visible letter is often several code units: गा is ग + a vowel sign, and
 * slicing between them shows a broken consonant and a dotted circle.
 */
let segmenter: Intl.Segmenter | null | undefined;

function getSegmenter(): Intl.Segmenter | null {
  if (segmenter === undefined) {
    segmenter = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
  }
  return segmenter;
}

/** The first whole-letter boundary at or after `index` (in UTF-16 units). */
export function graphemeBoundaryAtOrAfter(text: string, index: number): number {
  if (index <= 0) return 0;
  if (index >= text.length) return text.length;
  const seg = getSegmenter();
  if (!seg) {
    // Old browsers: at least never split a surrogate pair or leave a combining mark behind.
    let i = index;
    while (i < text.length && /[\p{M}‌‍\uDC00-\uDFFF]/u.test(text[i]!)) i++;
    return i;
  }
  for (const part of seg.segment(text)) {
    const end = part.index + part.segment.length;
    if (end >= index) return end;
  }
  return text.length;
}

/**
 * Split a suggestion into the part the shopper already typed and the part the
 * suggestion adds, when it starts with what was typed. Null when it does not.
 */
export function splitTypedPrefix(label: string, typed: string): { typed: string; rest: string } | null {
  const t = typed.trim().toLowerCase();
  if (!t || !label.toLowerCase().startsWith(t) || label.length <= t.length) return null;
  const cut = graphemeBoundaryAtOrAfter(label, t.length);
  if (cut >= label.length) return null;
  return { typed: label.slice(0, cut), rest: label.slice(cut) };
}
