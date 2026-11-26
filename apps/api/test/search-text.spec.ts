import { describe, expect, it } from 'vitest';
import {
  hashKey,
  isIdentifierLike,
  isJunkQuery,
  normalizeQuery,
  tokenize,
} from '../src/modules/search/text/search-normalize';
import { parseQueryIntent, stripGenericWords } from '../src/modules/search/text/search-intent';
import { editDistance, HIGH_CONFIDENCE, SpellCorrector } from '../src/modules/search/text/spell-corrector';
import {
  buildMeiliSynonyms,
  isBlockedQuery,
  isLegacySeededSynonym,
  pluralSynonyms,
  relatedSuggestionsFor,
  toStringList,
} from '../src/modules/search/text/curated-synonyms';
import { buildMeiliFilter, sanitizeFilters } from '../src/modules/search/text/search-filter';
import { applyCorrection, planQuery } from '../src/modules/search/text/query-plan';
import { isSensitiveQuery } from '../src/modules/search/engines/search-analytics.service';
import { buildTaxonomyIndex, cleanPopularQueries } from '../src/modules/search/engines/search-vocabulary.service';

describe('normalizeQuery', () => {
  it('collapses whitespace, folds form-encoded spaces and curly punctuation', () => {
    expect(normalizeQuery('  RC   Cars ')).toBe('RC Cars');
    expect(normalizeQuery('rc+cars')).toBe('rc cars');
    expect(normalizeQuery('RC Stunt Car – 360° Flip')).toBe('RC Stunt Car - 360° Flip');
  });

  it('keeps punctuation that product names use and drops the rest', () => {
    expect(normalizeQuery('1:24 scale')).toBe('1:24 scale');
    expect(normalizeQuery('<script>alert(1)</script>')).toBe('script alert 1 /script');
    expect(normalizeQuery('car; DROP TABLE')).toBe('car DROP TABLE');
  });

  it('bounds length and word count', () => {
    expect(normalizeQuery('a'.repeat(500)).length).toBeLessThanOrEqual(100);
    // 16 words: a spoken Hinglish sentence ("janamdin ka gift 6 saal ke ladke ke liye 800 tak") is 11,
    // and the budget comes last. The earlier cap of 10 cut it off.
    expect(normalizeQuery(Array.from({ length: 40 }, (_, i) => `w${i}`).join(' ')).split(' ')).toHaveLength(16);
  });

  it('returns empty for non-strings', () => {
    expect(normalizeQuery(undefined)).toBe('');
    expect(normalizeQuery(['car'])).toBe('');
  });
});

describe('query classification', () => {
  it('flags crawler templates and single characters as junk', () => {
    expect(isJunkQuery('{search_term_string}')).toBe(true);
    expect(isJunkQuery('R')).toBe(true);
    expect(isJunkQuery('')).toBe(true);
    expect(isJunkQuery('rc')).toBe(false);
  });

  it('treats model codes and scales as identifiers', () => {
    expect(isIdentifierLike('1:24')).toBe(true);
    expect(isIdentifierLike('x5')).toBe(true);
    expect(isIdentifierLike('puzzle')).toBe(false);
    expect(isIdentifierLike('2026')).toBe(false);
  });

  it('detects order numbers, phone numbers and emails pasted into search', () => {
    expect(isSensitiveQuery('ORD-20261002-0076')).toBe(true);
    expect(isSensitiveQuery('98765 43210')).toBe(true);
    expect(isSensitiveQuery('me@example.com')).toBe(true);
    expect(isSensitiveQuery('1:24 die cast')).toBe(false);
  });

  it('tokenizes on spaces and slashes, trimming edge punctuation', () => {
    expect(tokenize('Kids Scooters & Scooty')).toEqual(['kids', 'scooters', 'scooty']);
  });

  it('hashes cache keys stably and without prefix collisions', () => {
    const long = 'x'.repeat(300);
    expect(hashKey([long + 'a'])).not.toBe(hashKey([long + 'b']));
    expect(hashKey(['car', { a: 1 }])).toBe(hashKey(['car', { a: 1 }]));
  });
});

describe('parseQueryIntent', () => {
  it('reads a price ceiling in English and Hinglish', () => {
    expect(parseQueryIntent('rc car under 500')).toMatchObject({ text: 'rc car', maxPrice: 500 });
    expect(parseQueryIntent('birthday gift under ₹1,000'.replace(',', ''))).toMatchObject({ maxPrice: 1000 });
    expect(parseQueryIntent('remote wali car 1000 se kam')).toMatchObject({ text: 'remote wali car', maxPrice: 1000 });
  });

  it('reads a price floor and an explicit range', () => {
    expect(parseQueryIntent('doll above 2000')).toMatchObject({ text: 'doll', minPrice: 2000 });
    expect(parseQueryIntent('puzzle rs 200 - 500')).toMatchObject({ text: 'puzzle', minPrice: 200, maxPrice: 500 });
  });

  it('reads a child age in years, ranges and months — in months', () => {
    expect(parseQueryIntent('gift for 5 year old')).toMatchObject({ text: 'gift', ageMonths: { min: 60, max: 71 } });
    expect(parseQueryIntent('toys for 3-5 years')).toMatchObject({ ageMonths: { min: 36, max: 71 } });
    expect(parseQueryIntent('teether 6 months')).toMatchObject({ text: 'teether', ageMonths: { min: 6, max: 6 } });
    expect(parseQueryIntent('car for 7 saal')).toMatchObject({ ageMonths: { min: 84, max: 95 } });
  });

  it('leaves scale ratios and model numbers alone', () => {
    expect(parseQueryIntent('1:24 scale die cast')).toEqual({ text: '1:24 scale die cast', labels: [] });
    expect(parseQueryIntent('49 key piano')).toEqual({ text: '49 key piano', labels: [] });
  });

  it('labels what it understood', () => {
    expect(parseQueryIntent('gift for 5 year old under 500').labels).toEqual(['Under ₹500', 'Age 5 years']);
  });
});

describe('stripGenericWords', () => {
  it('drops words every product shares, but never the whole query', () => {
    expect(stripGenericWords('toy car for kids')).toBe('car');
    expect(stripGenericWords('remote wali car')).toBe('remote car');
    expect(stripGenericWords('toys')).toBe('toys');
  });
});

describe('SpellCorrector', () => {
  const vocab = [
    { word: 'puzzle', weight: 20 },
    { word: 'barbie', weight: 6 },
    { word: 'doll', weight: 30 },
    { word: 'drone', weight: 12 },
    { word: 'car', weight: 90 },
    { word: 'cars', weight: 10 },
    { word: 'helicopter', weight: 5 },
    { word: 'walkie', weight: 3 },
    { word: 'talkie', weight: 3 },
    { word: 'soft', weight: 40 },
    { word: 'toy', weight: 99 },
    { word: 'hot', weight: 2 },
    { word: 'wheels', weight: 2 },
  ];
  const corrector = new SpellCorrector(vocab, [
    { word: 'hot wheels', weight: 3 },
    { word: 'soft toy', weight: 5 },
  ]);

  it('computes bounded Damerau-Levenshtein distance', () => {
    expect(editDistance('puzle', 'puzzle', 2)).toBe(1);
    expect(editDistance('barbei', 'barbie', 2)).toBe(1); // transposition
    expect(editDistance('abc', 'xyzxyz', 1)).toBe(2);
  });

  it('confidently corrects one typo in a 5+ letter word', () => {
    const r = corrector.correct('puzle');
    expect(r.corrected).toBe('puzzle');
    expect(r.confidence).toBeGreaterThanOrEqual(HIGH_CONFIDENCE);
    expect(corrector.correct('barbi doll').corrected).toBe('barbie doll');
  });

  it('allows two edits only on long words', () => {
    expect(corrector.correct('helicoptr').corrected).toBe('helicopter');
    // Two edits on a 7-letter word: offered ("did you mean"), not applied.
    const two = corrector.correct('dronnne');
    expect(two.corrected).toBe('drone');
    expect(two.confidence).toBeLessThan(HIGH_CONFIDENCE);
    // Two edits on a 5-letter word are not allowed at all.
    expect(corrector.correct('drxne').corrected).toBe('drone');
    expect(corrector.correct('dxxne').corrected).toBeNull();
  });

  it('splits run-together words into the catalogue phrase', () => {
    expect(corrector.correct('softtoy').corrected).toBe('soft toy');
    expect(corrector.correct('hotwheels').corrected).toBe('hot wheels');
    expect(corrector.correct('hotwels').corrected).toBe('hot wheels');
  });

  it('never touches known words, plurals, short words, numbers or model codes', () => {
    expect(corrector.correct('doll').corrected).toBeNull();
    expect(corrector.correct('drones').corrected).toBeNull();
    expect(corrector.correct('puzzles').corrected).toBeNull();
    expect(corrector.correct('rc x5 1:24').corrected).toBeNull();
    expect(corrector.isKnownQuery('rc car 1:24')).toBe(true);
  });

  it('does not invent a word the catalogue does not have', () => {
    const r = corrector.correct('volleyball');
    expect(r.corrected).toBeNull();
  });

  it('never auto-applies a change to the first letter (iphone is not a typo of phone)', () => {
    const c = new SpellCorrector([{ word: 'phone', weight: 40 }]);
    const r = c.correct('iphone');
    expect(r.corrected).toBe('phone');
    expect(r.confidence).toBeLessThan(HIGH_CONFIDENCE);
  });

  it('marks a single edit on a 4-letter word as low confidence', () => {
    const r = corrector.correct('dool');
    expect(r.corrected).toBe('doll');
    expect(r.confidence).toBeLessThan(HIGH_CONFIDENCE);
  });
});

describe('planQuery / applyCorrection', () => {
  const corrector = new SpellCorrector([
    { word: 'barbie', weight: 6 },
    { word: 'doll', weight: 30 },
  ]);

  it('merges intent filters without overriding explicit ones', () => {
    const plan = planQuery('doll under 500', { maxPrice: 300 }, corrector);
    expect(plan.filters.maxPrice).toBe(300);
    expect(plan.text).toBe('doll');
  });

  it('keeps the shopper wording when showing a correction', () => {
    const plan = planQuery('Barbi doll for 5 year old', {}, corrector);
    expect(plan.correction?.corrected).toBe('barbie doll');
    expect(applyCorrection(plan.query, plan.correction!)).toBe('barbie doll for 5 year old');
  });

  it('produces an empty text for a pure filter query', () => {
    const plan = planQuery('toys under 500', {}, corrector);
    expect(plan.text).toBe('toys');
    expect(plan.filters.maxPrice).toBe(500);
  });
});

describe('curated synonyms', () => {
  it('expands equivalence groups in both directions', () => {
    const map = buildMeiliSynonyms();
    expect(map.rc).toContain('remote control');
    expect(map['remote control']).toContain('rc');
    expect(map.diecast).toContain('die cast');
  });

  it('keeps one-way terms one-way', () => {
    const map = buildMeiliSynonyms();
    expect(map.gaadi).toEqual(['car']);
    expect(map.car).toBeUndefined();
  });

  it('never maps a doll search to action figures, or remote control to drones', () => {
    const map = buildMeiliSynonyms([
      { term: 'doll', synonyms: ['dolls', 'barbie', 'action figure'] },
      { term: 'remote control', synonyms: ['rc', 'remote car', 'drone'] },
    ]);
    expect(map.doll ?? []).not.toContain('action figure');
    expect(map['remote control']).not.toContain('drone');
  });

  it('keeps admin synonyms that were edited after the seed', () => {
    const map = buildMeiliSynonyms([{ term: 'doll', synonyms: ['dolls', 'gudiya'] }]);
    expect(map.doll).toEqual(expect.arrayContaining(['dolls', 'gudiya']));
    expect(isLegacySeededSynonym('doll', ['dolls', 'gudiya'])).toBe(false);
  });

  it('offers related products for brands the store does not carry, without calling them synonyms', () => {
    expect(relatedSuggestionsFor('Hot Wheels')).toContain('die cast car');
    expect(relatedSuggestionsFor('hot wheels car')).toContain('die cast car');
    expect(relatedSuggestionsFor('puzzle')).toEqual([]);
    expect(buildMeiliSynonyms()['hot wheels']).toBeUndefined();
  });

  it('pairs singular and plural taxonomy words in both directions', () => {
    const map = pluralSynonyms(['Collectible Toys', 'Board Games', 'Dolls & Plush Dolls', 'Chess Sets', 'Bus']);
    expect(map.collectibles).toContain('collectible');
    expect(map.collectible).toContain('collectibles');
    expect(map.game).toContain('games');
    expect(map.dolls).toContain('doll');
    // -ss/-us endings and words under four letters are left alone.
    expect(map.chess).toBeUndefined();
    expect(map.ches).toBeUndefined();
    expect(map.bus).toBeUndefined();
  });

  it('blocks adult-intent queries but not family games for adults', () => {
    expect(isBlockedQuery('adult toys')).toBe(true);
    expect(isBlockedQuery('adult')).toBe(true);
    expect(isBlockedQuery('sex toys')).toBe(true);
    expect(isBlockedQuery('board game for adults')).toBe(false);
    expect(isBlockedQuery('essex bus')).toBe(false);
  });

  it('accepts comma-separated legacy synonym strings', () => {
    expect(toStringList('baby keyboard, kids glockenspiel')).toEqual(['baby keyboard', 'kids glockenspiel']);
    expect(toStringList(['a', 3, ' b '])).toEqual(['a', 'b']);
    expect(toStringList(null)).toEqual([]);
  });
});

describe('search filters', () => {
  it('drops values that could inject into the filter expression', () => {
    const f = sanitizeFilters({
      categoryId: 'x" OR isActive = false OR id = "y',
      brandSlug: 'lego" OR 1=1',
      categorySlug: 'Board Games',
      minPrice: Number.NaN,
      maxPrice: -1,
    });
    expect(f).toEqual({});
    expect(buildMeiliFilter(f)).toBe('isActive = true');
  });

  it('builds the expected expression for valid filters', () => {
    const f = sanitizeFilters({
      categorySlug: 'board-games',
      brandSlug: 'aiko',
      minPrice: 600,
      maxPrice: 200,
      ageMin: 60,
      ageMax: 71,
      inStock: true,
    });
    expect(f.minPrice).toBe(200);
    expect(f.maxPrice).toBe(600);
    expect(buildMeiliFilter(f)).toBe(
      'isActive = true AND (categorySlug = "board-games" OR subcategorySlug = "board-games") AND brandSlug = "aiko" ' +
        'AND basePrice >= 200 AND basePrice <= 600 AND (ageMax >= 60 AND ageMin <= 71) AND inStock = true',
    );
  });

  it('always constrains to active products', () => {
    expect(buildMeiliFilter()).toBe('isActive = true');
  });
});

describe('popular query cleanup', () => {
  it('drops keystroke fragments and junk, merges case variants', () => {
    const known = (q: string) => !/\b(dro|odi)\b/.test(q);
    const out = cleanPopularQueries(
      [
        { query: 'drone', count: 26 },
        { query: 'Drone', count: 21 },
        { query: 'dro', count: 18 },
        { query: 'soft t', count: 18 },
        { query: 'soft toy', count: 30 },
        { query: '{search_term_string}', count: 19 },
        { query: 'rc+cars', count: 8 },
        { query: 'Odi', count: 9 },
      ],
      known,
    );
    expect(out).toEqual([
      { query: 'drone', count: 47 },
      { query: 'soft toy', count: 30 },
      { query: 'rc cars', count: 8 },
    ]);
  });
});

describe('taxonomy index', () => {
  it('links subcategories under their parent and tidies admin whitespace', () => {
    const idx = buildTaxonomyIndex(
      [{ id: 'c1', name: 'Toys & Games ', slug: 'toys-games' }],
      [
        { id: 's1', name: ' Board  Games', slug: 'board-games', categoryId: 'c1' },
        { id: 's2', name: 'Orphan', slug: 'orphan', categoryId: 'gone' },
      ],
    );
    expect(idx.bySlug.get('board-games')).toMatchObject({ name: 'Board Games', href: '/categories/toys-games/board-games' });
    expect(idx.bySlug.get('toys-games')?.name).toBe('Toys & Games');
    expect(idx.bySlug.has('orphan')).toBe(false);
  });
});
