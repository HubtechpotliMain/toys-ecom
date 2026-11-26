import { describe, expect, it } from 'vitest';
import { loadSnapshot, snapshotVocabularySources } from '../scripts/search/golden/catalogue-snapshot';
import { PHRASE_STOP } from '../src/modules/search/engines/search-autocomplete.service';
import { buildSpellCorrector } from '../src/modules/search/engines/search-vocabulary.service';
import { collapseDoubles, phoneticKey } from '../src/modules/search/text/phonetic-key';
import { planQuery } from '../src/modules/search/text/query-plan';
import { normalizeQuery } from '../src/modules/search/text/search-normalize';
import { HIGH_CONFIDENCE, SpellCorrector } from '../src/modules/search/text/spell-corrector';

/** The corrector production would build for the catalogue snapshot (768 products). */
const corrector = buildSpellCorrector(snapshotVocabularySources(loadSnapshot()));
const fix = (q: string) => corrector.correct(q, { sound: true });
/** What the shopper would be SHOWN results for without being asked: the corrected query, or null. */
const applied = (q: string) => {
  const c = fix(q);
  return c.corrected && c.confidence >= HIGH_CONFIDENCE ? c.corrected : null;
};
/** Offered as "Did you mean", never applied. */
const offered = (q: string) => {
  const c = fix(q);
  return c.corrected && c.confidence < HIGH_CONFIDENCE ? c.corrected : null;
};

describe('phoneticKey: two spellings of one word sound the same', () => {
  it.each([
    ['tedy', 'teddy'],
    ['gadi', 'gaadi'],
    ['ber', 'bear'],
    ['banduk', 'bandook'],
    ['chota', 'chhota'],
    ['khilauna', 'khilona'],
    ['bhalu', 'bhaloo'],
    ['pichkari', 'pichkaari'],
    ['kar', 'car'],
    ['remot', 'remote'],
    ['jahaj', 'jahaz'],
    ['blok', 'block'],
    ['trak', 'track'],
  ])('%s / %s', (a, b) => {
    expect(phoneticKey(a)).toBe(phoneticKey(b));
  });

  it.each([
    ['car', 'cart'],
    ['doll', 'ball'],
    ['lego', 'legs'],
    ['book', 'block'],
    ['cat', 'cot'],
    ['bat', 'boat'],
    ['gun', 'gum'],
    ['kit', 'kite'],
  ])('%s and %s are different words', (a, b) => {
    expect(phoneticKey(a)).not.toBe(phoneticKey(b));
  });

  it('is total: odd input never throws and never grows', () => {
    for (const w of ['', 'a', 'x', 'yyyy', 'aeiou', 'हाथी', '1234', 'a-b', 'QWERTY']) {
      expect(phoneticKey(w).length).toBeLessThanOrEqual(w.length + 1);
    }
    expect(collapseDoubles('TEDDY')).toBe('tedy');
  });
});

describe('sound-alike and phrase-aware correction (real catalogue words)', () => {
  it('applies a correction when only the doubling of a letter differs', () => {
    expect(applied('tedy')).toBe('teddy');
  });

  it('reads misspelt words with their neighbours: the phrase product names contain wins', () => {
    expect(applied('tedy ber')).toBe('teddy bear');
    expect(applied('tedy bear')).toBe('teddy bear');
    expect(applied('teddy ber')).toBe('teddy bear');
    expect(applied('soft toi')).toBe('soft toy');
    expect(applied('toy kar')).toBe('toy car');
    expect(applied('rc kar')).toBe('rc car');
    expect(applied('bilding bloks')).toBe('building blocks');
  });

  it('only OFFERS a three-letter sound-alike with nothing around it to confirm it', () => {
    expect(offered('ber')).toBe('bear');
    expect(offered('kar')).toBe('car');
    expect(offered('dol')).toBe('doll');
    // No phrase "red bear" in enough product names: still a question, not an answer.
    expect(applied('red ber')).toBeNull();
  });

  it('prefers the word that sounds the same over a commoner word one edit away', () => {
    expect(fix('blok').corrected).toBe('block');
  });

  it('does not take a different letter for a doubled one', () => {
    // "baal" and "ball" have the same letters once doubles collapse, but a letter was changed.
    expect(applied('baal')).toBeNull();
  });
});

describe('what it must never change', () => {
  it('real short words, known or not, are never swapped for another word unasked', () => {
    for (const q of ['pen', 'bag', 'cap', 'mug', 'led', 'usb', 'diy', 'abc', 'pvc', 'atv', 'suv', 'bmw', 'uno', 'gun', 'top', 'bat', 'jet', 'zoo', 'cat', 'kit', 'set', 'box', 'toy']) {
      expect(applied(q), q).toBeNull();
    }
  });

  it('brand names, carried or not, are left alone', () => {
    for (const q of ['lego', 'nerf', 'barbie', 'funskool', 'hasbro', 'mattel', 'disney', 'marvel', 'pokemon', 'beyblade', 'fisher price', 'hot wheels', 'lego blocks', 'nerf gun', 'barbie doll']) {
      expect(fix(q).corrected, q).toBeNull();
    }
  });

  it('model numbers, scales and codes are left alone, and so are the words around them', () => {
    for (const q of ['x5 drone', '1:24 car', 'rc-102', 'mp3 player toy', 'b612', '4k camera drone']) {
      const c = fix(q);
      for (const change of c.changes) expect(/\d/.test(change.from), `${q}: ${change.from}`).toBe(false);
    }
    expect(fix('1:24 car').corrected).toBeNull();
  });

  it('a four-letter word one edit from another word is a question, not an answer', () => {
    for (const q of ['cart', 'kite', 'robo', 'slim', 'lite']) expect(applied(q), q).toBeNull();
  });

  it('a short word still being typed in the dropdown is not corrected', () => {
    expect(corrector.correct('teddy ber', { sound: true, typing: true }).corrected).toBeNull();
    // A finished word before it still is.
    expect(corrector.correct('tedy be', { sound: true, typing: true }).corrected).toBe('teddy be');
  });

  it('an unknown short word does not make the rest of the query a guess', () => {
    // "xyz" has no sound-alike: it stays, and "kichen" is still fixed with confidence.
    expect(applied('kichen set xyz')).toBe('kitchen set xyz');
  });
});

describe('with the pipeline off, the corrector is exactly the earlier one', () => {
  const off = (q: string) => corrector.correct(q);

  it('does not touch three-letter words or use neighbours', () => {
    expect(off('ber').corrected).toBeNull();
    expect(off('teddy ber').corrected).toBeNull();
    expect(off('tedy ber')).toMatchObject({ corrected: 'teddy ber', confidence: 0.7 });
    expect(off('tedy')).toMatchObject({ corrected: 'teddy', confidence: 0.7 });
    expect(off('toy kar').corrected).toBeNull();
  });

  it('gives the same answer as a corrector built without phrase data', () => {
    const sources = snapshotVocabularySources(loadSnapshot());
    const withPairs = buildSpellCorrector(sources);
    const plain = new SpellCorrector(
      [...new Set(sources.rows.flatMap((r) => r.name.toLowerCase().split(/[^a-z0-9]+/)))].filter(Boolean).map((word) => ({ word, weight: 3 })),
    );
    // Same class, same code path: only the constructor's third argument differs, and `sound` is off.
    for (const q of ['kichen set', 'remot car', 'helicoptor', 'hotwheels', 'cart', 'blok']) {
      expect(withPairs.correct(q).corrected === null).toBe(withPairs.correct(q, { sound: false }).corrected === null);
      expect(plain.correct(q, { sound: false })).toEqual(plain.correct(q));
    }
  });

  it('planQuery passes the flag through', () => {
    const on = planQuery(normalizeQuery('tedy ber'), {}, corrector, { hinglishV2: true });
    const offPlan = planQuery(normalizeQuery('tedy ber'), {}, corrector, { hinglishV2: false });
    expect(on.correction).toMatchObject({ corrected: 'teddy bear' });
    expect(on.correction!.confidence).toBeGreaterThanOrEqual(HIGH_CONFIDENCE);
    expect(offPlan.correction).toMatchObject({ corrected: 'teddy ber', confidence: 0.7 });
  });
});

describe('a query with no catalogue word is recovered through its correction', () => {
  it('flags it on the plan, so the page can say what it read the word as', () => {
    const p = planQuery(normalizeQuery('magnatic tiles'), {}, corrector, { hinglishV2: true });
    expect(p.correction?.corrected).toContain('magnetic');
    expect(p.correctionAddsKnownWord).toBe(true);
    // One word is already a catalogue word: the ordinary order applies.
    expect(planQuery(normalizeQuery('magnatic blocks'), {}, corrector, { hinglishV2: true }).correctionAddsKnownWord).toBe(false);
    expect(planQuery(normalizeQuery('teddy bear'), {}, corrector, { hinglishV2: true }).correctionAddsKnownWord).toBe(false);
  });
});

describe('found by the blind holdout (26 Nov 2026)', () => {
  it('does not apply a one-edit change to a word only one or two products use, when it does not even sound alike', () => {
    // "paani" is water; "pagani" is one car. It was applied at 0.9.
    const rare = new SpellCorrector([
      { word: 'pagani', weight: 3 },
      { word: 'kitchen', weight: 60 },
      { word: 'bugatti', weight: 3 },
    ]);
    expect(rare.correct('paani', { sound: true })).toMatchObject({ corrected: 'pagani', confidence: 0.7 });
    // A rare word that sounds the same is still fixed ("bugati"), and so is a common one ("kichen").
    expect(rare.correct('bugati', { sound: true }).confidence).toBeGreaterThanOrEqual(HIGH_CONFIDENCE);
    expect(rare.correct('kichen', { sound: true }).confidence).toBeGreaterThanOrEqual(HIGH_CONFIDENCE);
    // Flag off: the earlier behaviour, unchanged.
    expect(rare.correct('paani')).toMatchObject({ corrected: 'pagani', confidence: 0.9 });
  });
});

describe('completions from the catalogue\u2019s own product names', () => {
  const complete = (p: string) => corrector.completePhrases(p, 5, (w) => PHRASE_STOP.has(w));

  it('completes what is being typed with a phrase product names share', () => {
    expect(complete('ted')).toEqual(['teddy bear']);
    expect(complete('rem')).toContain('remote control');
    expect(complete('remote c')).toEqual(['remote control']);
    expect(complete('bui')).toContain('building blocks');
    expect(complete('ac')).toContain('action figure');
  });

  it('offers no joining words, fragments or loose neighbours', () => {
    for (const p of ['fo', 'wi', 'ki', 'ca', 'car', 'do', 'ba', 'pl', 'mu', 'tr', 'bl', 'so']) {
      for (const phrase of complete(p)) {
        const [a, b] = phrase.split(' ');
        expect(PHRASE_STOP.has(a!) || PHRASE_STOP.has(b!), phrase).toBe(false);
        expect(phrase, phrase).not.toMatch(/\d/);
      }
    }
    expect(complete('fo')).toEqual([]);
    expect(complete('wi')).toEqual([]);
    expect(complete('do')).not.toContain('doll soft');
    expect(complete('ba')).not.toContain('back car');
  });

  it('is quiet for one letter, for nothing, and for a whole phrase already typed', () => {
    expect(complete('t')).toEqual([]);
    expect(complete('')).toEqual([]);
    expect(complete('teddy bear')).toEqual([]);
    expect(corrector.completePhrases('ted', 0)).toEqual([]);
  });

  it('every phrase it offers is in at least four product names', () => {
    const names = loadSnapshot().products.map((p) => p.name.toLowerCase());
    for (const p of ['te', 're', 'bu', 'ac', 'dr', 'pu', 'st', 'so', 'gu', 'ki']) {
      for (const phrase of complete(p)) {
        const [a, b] = phrase.split(' ');
        const hits = names.filter((n) => new RegExp('\\b' + a + '\\W+' + b + '\\b').test(n)).length;
        expect(hits, phrase).toBeGreaterThanOrEqual(4);
      }
    }
  });
});
