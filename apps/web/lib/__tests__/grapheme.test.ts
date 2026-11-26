import { describe, expect, it } from 'vitest';
import { graphemeBoundaryAtOrAfter, splitTypedPrefix } from '../search/grapheme';

describe('splitTypedPrefix', () => {
  it('splits a Latin suggestion at what was typed', () => {
    expect(splitTypedPrefix('teddy bear', 'ted')).toEqual({ typed: 'ted', rest: 'dy bear' });
    expect(splitTypedPrefix('Teddy Bear', '  TED ')).toEqual({ typed: 'Ted', rest: 'dy Bear' });
  });

  it('returns null when the suggestion does not start with it, or adds nothing', () => {
    expect(splitTypedPrefix('soft toy', 'ted')).toBeNull();
    expect(splitTypedPrefix('teddy', 'teddy')).toBeNull();
    expect(splitTypedPrefix('teddy', '')).toBeNull();
  });

  it('never cuts a Hindi letter from its vowel sign', () => {
    // Typed ग (one code unit); the label starts with गा (two). The cut moves past the vowel sign.
    expect(splitTypedPrefix('गाड़ी खिलौना', 'ग')).toEqual({ typed: 'गा', rest: 'ड़ी खिलौना' });
    // Typed up to ड (before its nukta and vowel sign).
    expect(splitTypedPrefix('गाड़ी खिलौना', 'गाड')).toEqual({ typed: 'गाड़ी', rest: ' खिलौना' });
  });

  it('never cuts an emoji in half', () => {
    const label = '🚗 car';
    expect(graphemeBoundaryAtOrAfter(label, 1)).toBe(2);
  });

  it('clamps out-of-range positions', () => {
    expect(graphemeBoundaryAtOrAfter('car', -3)).toBe(0);
    expect(graphemeBoundaryAtOrAfter('car', 99)).toBe(3);
    expect(graphemeBoundaryAtOrAfter('car', 2)).toBe(2);
  });
});
