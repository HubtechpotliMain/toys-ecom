import { describe, expect, it } from 'vitest';
import { loadSnapshot } from '../scripts/search/golden/catalogue-snapshot';
import { termMatcher } from '../scripts/search/golden/golden-score';
import { flagEnabled, flagValue, fnv1a, isFlagOn, parseFlagValue, rolloutBucket } from '../src/common/utils/feature-flags';
import { foldDevanagariDigits, hasDevanagari, hindiKey, transliterateDevanagari } from '../src/modules/search/text/devanagari';
import { HINDI_FUNCTION_TERMS, HINDI_PRODUCT_TERMS, rewriteHindiScript } from '../src/modules/search/text/hindi-lexicon';
import { applyCorrection, informativeText, planQuery } from '../src/modules/search/text/query-plan';
import { isBlockedQuery } from '../src/modules/search/text/curated-synonyms';
import { isJunkQuery, normalizeQuery, tokenize } from '../src/modules/search/text/search-normalize';
import { HIGH_CONFIDENCE } from '../src/modules/search/text/spell-corrector';
import { searchCacheControl } from '../src/modules/search/search.controller';
import { storefrontFlags } from '../src/modules/settings/settings.service';

describe('Hindi script survives normalisation', () => {
  it.each(['गाड़ी', 'खिलौना', 'गुड़िया', 'पिचकारी', 'बंदूक', 'टेडी बियर'])('keeps %s whole', (word) => {
    expect(normalizeQuery(word)).toBe(word.normalize('NFKC'));
    expect(tokenize(normalizeQuery(word)).join(' ')).toBe(word.normalize('NFKC'));
  });

  it('keeps a mixed-script query in one piece', () => {
    expect(normalizeQuery('remote वाली गाड़ी')).toBe('remote वाली गाड़ी');
    expect(tokenize('remote वाली गाड़ी')).toEqual(['remote', 'वाली', 'गाड़ी']);
  });

  it('turns Hindi digits into ordinary ones', () => {
    expect(normalizeQuery('५ साल')).toBe('5 साल');
    expect(foldDevanagariDigits('₹५०० तक')).toBe('₹500 तक');
  });

  it('drops invisible joiners and Hindi punctuation, not the letters', () => {
    expect(normalizeQuery('गा‍ड़ी।')).toBe('गाड़ी');
    expect(normalizeQuery('  गाड़ी,   कार!! ')).toBe('गाड़ी कार');
  });

  it('still treats one bare letter as junk, in either script', () => {
    expect(isJunkQuery('क')).toBe(true);
    expect(isJunkQuery('a')).toBe(true);
    expect(isJunkQuery('बस')).toBe(false);
    expect(isJunkQuery('का')).toBe(false);
  });

  it('does not change Latin queries', () => {
    expect(normalizeQuery('RC  Cars+under 500')).toBe('RC Cars under 500');
    expect(normalizeQuery('1:24 die-cast')).toBe('1:24 die-cast');
    expect(normalizeQuery('café crème')).toBe('café crème');
    expect(tokenize("kid's toy/car")).toEqual(["kid's", 'toy', 'car']);
  });

  it('drops marks that have no letter to sit on: emoji selectors, keycaps, bare signs', () => {
    expect(normalizeQuery('car ❤️')).toBe('car');
    expect(normalizeQuery('5️⃣ saal car')).toBe('5 saal car');
    expect(isJunkQuery(normalizeQuery('❤️❤️'))).toBe(true);
    expect(isJunkQuery(normalizeQuery('ाा'))).toBe(true);
    expect(isJunkQuery(normalizeQuery('़़'))).toBe(true);
  });

  it('treats a zero-width space as a space and removes joiners', () => {
    expect(normalizeQuery('remote​control car')).toBe('remote control car');
    expect(normalizeQuery('से‍क्स')).toBe('सेक्स');
    expect(isBlockedQuery(rewriteHindiScript(normalizeQuery('से‍क्स टॉय')).text)).toBe(true);
  });

  it('never cuts a long query through the middle of a character', () => {
    const long = normalizeQuery(`${'a'.repeat(99)}😀😀`);
    expect(long).toBe('a'.repeat(99));
    const astral = normalizeQuery(`${'a'.repeat(99)}𝒳𝒳`);
    expect(/[\uD800-\uDBFF]$/.test(astral)).toBe(false);
  });
});

describe('transliteration fallback', () => {
  it.each([
    ['गाड़ी', 'gaadi'],
    ['लड़की', 'ladki'],
    ['गुड़िया', 'gudiya'],
    ['बंदूक', 'bandook'],
    ['खिलौना', 'khilauna'],
    ['कार', 'kaar'],
    ['कमल', 'kamal'],
    ['सरकारी', 'sarkaari'],
    ['लंबा', 'lamba'],
    ['ज़ू', 'zoo'],
    ['फ़ोन', 'fon'],
  ])('%s -> %s', (hindi, latin) => {
    expect(transliterateDevanagari(hindi)).toBe(latin);
  });

  it('leaves Latin text and the Latin part of a mixed word alone', () => {
    expect(transliterateDevanagari('remote')).toBe('remote');
    expect(transliterateDevanagari('RCकार')).toBe('RCkaar');
  });

  it('gives one lookup key to spelling variants', () => {
    expect(hindiKey('गाड़ी')).toBe(hindiKey('गाडी'));
    expect(hindiKey('चाँद')).toBe(hindiKey('चांद'));
    expect(hasDevanagari('car')).toBe(false);
  });
});

describe('Hindi dictionary', () => {
  it.each([
    ['गाड़ी', 'car'],
    ['गाडी', 'car'],
    ['गुड़िया', 'doll'],
    ['बंदूक', 'gun'],
    ['भालू', 'teddy'],
    ['टेडी बियर', 'teddy bear'],
    ['रिमोट कार', 'remote car'],
    ['remote वाली गाड़ी', 'remote wali car'],
    ['रिमोट वाली कार', 'remote wali car'],
    ['खिलौना', 'khilona'],
    ['पिचकारी', 'pichkari'],
    ['5 साल के बच्चे के लिए खिलौना', '5 saal ke bacche ke liye khilona'],
    ['लड़की के लिए गिफ्ट', 'ladki ke liye gift'],
    ['500 रुपये से कम', '500 rs se kam'],
    ['500 रु. से कम गाड़ी', '500 rs se kam car'],
    // plurals, spelling variants and half-nasals
    ['गाड़ियों', 'car'],
    ['गुड़ियाँ', 'doll'],
    ['खिलौनों', 'khilone'],
    ['बन्दर', 'monkey'],
    ['चुम्बक', 'magnetic'],
    ['फुटबाल', 'football'],
    ['ब्लाक', 'blocks'],
    // phrases that only mean something together
    ['हवाई जहाज', 'plane'],
    ['पानी का जहाज', 'boat'],
    ['बोर्ड गेम', 'board game'],
    ['रिमोट कंट्रोल कार', 'remote control car'],
    ['पानी', 'water'],
    // not stocked: its real name, so nothing can "correct" it into a car
    ['घड़ी', 'watch'],
  ])('reads %s as %s', (hindi, latin) => {
    expect(rewriteHindiScript(normalizeQuery(hindi)).text).toBe(latin);
  });

  it('says how each word was read', () => {
    const r = rewriteHindiScript('remote वाली गाड़ी ज़ू');
    expect(r.words).toEqual([
      { from: 'वाली', as: 'wali', kind: 'function' },
      { from: 'गाड़ी', as: 'car', kind: 'product' },
      { from: 'ज़ू', as: 'zoo', kind: 'transliterated' },
    ]);
  });

  it('never points a product word at something the catalogue cannot find', () => {
    const names = loadSnapshot().products.map((p) => p.name);
    const dead = Object.entries(HINDI_PRODUCT_TERMS)
      .filter(([, english]) => !names.some((name) => termMatcher(english).test(name)))
      .map(([hindi, english]) => `${hindi} -> ${english}`);
    expect(dead).toEqual([]);
  });

  it('keeps the two lists apart and in Latin letters', () => {
    const product = new Set(Object.keys(HINDI_PRODUCT_TERMS).map(hindiKey));
    const both = Object.keys(HINDI_FUNCTION_TERMS).filter((w) => product.has(hindiKey(w)));
    expect(both).toEqual([]);
    for (const latin of [...Object.values(HINDI_PRODUCT_TERMS), ...Object.values(HINDI_FUNCTION_TERMS)]) {
      expect(latin).toMatch(/^[a-z]+( [a-z]+)*$/);
    }
    expect(Object.keys(HINDI_PRODUCT_TERMS).length + Object.keys(HINDI_FUNCTION_TERMS).length).toBeGreaterThanOrEqual(150);
  });
});

describe('query plan with Hindi script', () => {
  const on = { hinglishV2: true };

  it('searches the catalogue word and remembers what was typed', () => {
    const plan = planQuery('गाड़ी', {}, null, on);
    expect(plan.query).toBe('गाड़ी');
    expect(plan.latin).toBe('car');
    expect(plan.text).toBe('car');
    expect(plan.understood).toEqual({ from: 'गाड़ी', as: 'car' });
  });

  it('strips Hindi fillers like their Latin spellings', () => {
    const plan = planQuery('remote वाली गाड़ी', {}, null, on);
    expect(plan.text).toBe('remote car');
    expect(plan.understood).toEqual({ from: 'remote वाली गाड़ी', as: 'remote car' });
  });

  it('reads an age written with Hindi digits and words', () => {
    const plan = planQuery(normalizeQuery('५ साल की गुड़िया'), {}, null, on);
    expect(plan.filters.ageMin).toBe(60);
    expect(plan.filters.ageMax).toBe(71);
    expect(plan.text).toBe('doll');
  });

  it('reads a budget written in Hindi', () => {
    const plan = planQuery(normalizeQuery('गाड़ी ५०० रुपये से कम'), {}, null, on);
    expect(plan.filters.maxPrice).toBe(500);
    expect(plan.text).toBe('car');
  });

  it('builds the "showing results for" text from the Latin reading, not the Hindi text', () => {
    const corrector = {
      has: () => false,
      isKnownQuery: () => false,
      correct: () => ({ corrected: 'puzzle car', confidence: 0.9, changes: [{ from: 'puzle', to: 'puzzle', distance: 1 }] }),
    };
    const plan = planQuery('puzle गाड़ी', {}, corrector as never, on);
    expect(plan.latin).toBe('puzle car');
    // The Hindi original has no "puzle car" to patch; the Latin reading does.
    expect(applyCorrection(plan.latin, plan.correction!)).toBe('puzzle car');
    expect(plan.correction!.confidence).toBe(0.9);
  });

  it('caps a correction that changes a word it only transliterated, so it is offered and never applied', () => {
    const corrector = {
      has: () => false,
      isKnownQuery: () => false,
      correct: () => ({ corrected: 'patola', confidence: 0.95, changes: [{ from: 'patila', to: 'patola', distance: 1 }] }),
    };
    const guessed = planQuery('पतीला', {}, corrector as never, on);
    expect(guessed.latin).toBe('patila');
    expect(guessed.correction!.confidence).toBeLessThan(HIGH_CONFIDENCE);
    // The same correction on a word the shopper typed in Latin keeps its confidence.
    expect(planQuery('patila', {}, corrector as never, on).correction!.confidence).toBe(0.95);
  });

  it('completes a half-typed Hindi word only for the dropdown, and only when it is unambiguous', () => {
    expect(planQuery('गाड़', {}, null, { hinglishV2: true, typing: true }).text).toBe('car');
    expect(planQuery('गुड़ि', {}, null, { hinglishV2: true, typing: true }).text).toBe('doll');
    // बं starts both बंदर (monkey) and बंदूक (gun): no guess.
    expect(rewriteHindiScript('बं', { completeLastWord: true }).words[0]!.kind).toBe('transliterated');
    // A submitted search is made of finished words.
    expect(rewriteHindiScript('गाड़').words[0]!.kind).toBe('transliterated');
    // Only the last word can be half-typed.
    expect(rewriteHindiScript('गाड़ वाली', { completeLastWord: true }).text).toBe('gaad wali');
  });

  it('keeps only the words that can find a product when not all can be matched', () => {
    const vocab = new Set(['bandook', 'stem', 'teddy', 'steel', 'kitchen', '8', '360']);
    const corrector = { has: (w: string) => vocab.has(w.toLowerCase()) } as never;
    expect(informativeText('ladko bandook', corrector)).toBe('bandook');
    expect(informativeText('stem 8', corrector)).toBe('stem');
    expect(informativeText('steel kitchen', corrector)).toBe('steel kitchen');
    // Nothing known: nothing better to fall back on.
    expect(informativeText('tedy ber', corrector)).toBe('tedy ber');
    // A bare number alone stays; so does one with nothing else known.
    expect(informativeText('360', corrector)).toBe('360');
    expect(informativeText('zzz 8', corrector)).toBe('zzz 8');
    expect(informativeText('ladko bandook', null)).toBe('ladko bandook');
  });

  it('says nothing was rewritten for a Latin query', () => {
    const plan = planQuery('rc car', {}, null, on);
    expect(plan.latin).toBe('rc car');
    expect(plan.understood).toBeNull();
  });

  it('leaves Hindi script untouched when the pipeline is off', () => {
    const plan = planQuery('गाड़ी', {}, null, { hinglishV2: false });
    expect(plan.latin).toBe('गाड़ी');
    expect(plan.text).toBe('गाड़ी');
    expect(plan.understood).toBeNull();
    expect(planQuery('गाड़ी', {}, null).understood).toBeNull();
  });

  it('lets the adult-content block see through the script', () => {
    expect(isBlockedQuery(rewriteHindiScript('सेक्स टॉय').text)).toBe(true);
  });
});

describe('rollout flags', () => {
  it('reads on, off and percentages, and fails closed on nonsense', () => {
    expect(parseFlagValue('on', 'off')).toBe('on');
    expect(parseFlagValue('TRUE', 'off')).toBe('on');
    expect(parseFlagValue('off', 'on')).toBe('off');
    expect(parseFlagValue('25', 'off')).toBe(25);
    expect(parseFlagValue('100', 'off')).toBe('on');
    expect(parseFlagValue('0', 'on')).toBe('off');
    expect(parseFlagValue('', 'on')).toBe('on');
    expect(parseFlagValue(undefined, 'off')).toBe('off');
    expect(parseFlagValue('yes please', 'on')).toBe('off');
    expect(parseFlagValue('150', 'on')).toBe('off');
  });

  it('defaults to on in development and test, and off everywhere else', () => {
    expect(flagValue('SEARCH_HINGLISH_V2', { NODE_ENV: 'development' })).toBe('on');
    expect(flagValue('PLP_CONTINUOUS_SCROLL', { NODE_ENV: 'test' })).toBe('on');
    expect(flagValue('SEARCH_HINGLISH_V2', { NODE_ENV: 'production' })).toBe('off');
    expect(flagValue('SEARCH_HINGLISH_V2', { NODE_ENV: 'production', SEARCH_HINGLISH_V2: '10' })).toBe(10);
    // Fail closed: an environment that does not say what it is counts as production.
    expect(flagValue('SEARCH_HINGLISH_V2', {})).toBe('off');
    expect(flagValue('HOME_FEED_ENABLED', { NODE_ENV: 'staging' })).toBe('off');
    expect(flagValue('SEARCH_HINGLISH_V2', { NODE_ENV: 'production', SEARCH_HINGLISH_V2: ' ON ' })).toBe('on');
    expect(flagValue('SEARCH_HINGLISH_V2', { NODE_ENV: 'development', SEARCH_HINGLISH_V2: 'onn' })).toBe('off');
  });

  it('stops shared caches reusing search answers only while the rollout is a percentage', () => {
    expect(searchCacheControl({ NODE_ENV: 'production' })).toBe('public, max-age=30, s-maxage=60');
    expect(searchCacheControl({ NODE_ENV: 'production', SEARCH_HINGLISH_V2: 'on' })).toBe('public, max-age=30, s-maxage=60');
    expect(searchCacheControl({ NODE_ENV: 'production', SEARCH_HINGLISH_V2: '10' })).toBe('private, max-age=30');
    expect(searchCacheControl({ NODE_ENV: 'production', SEARCH_HINGLISH_V2: '50' })).toBe('private, max-age=30');
  });

  it('keeps the LLM rewrite and hybrid search off everywhere unless set', () => {
    expect(flagValue('SEARCH_LLM_REWRITE', { NODE_ENV: 'development' })).toBe('off');
    expect(flagValue('SEARCH_HYBRID', { NODE_ENV: 'development' })).toBe('off');
    expect(flagEnabled('SEARCH_LLM_REWRITE', 'guest_1', { NODE_ENV: 'development', SEARCH_LLM_REWRITE: 'on' })).toBe(true);
  });

  it('puts a visitor in the same bucket as the storefront does', () => {
    // The same four values are pinned in apps/web/lib/__tests__/flags.test.ts.
    expect(rolloutBucket('PLP_CONTINUOUS_SCROLL', 'guest_abc')).toBe(37);
    expect(rolloutBucket('HOME_FEED_ENABLED', 'guest_abc')).toBe(9);
    expect(rolloutBucket('SEARCH_HINGLISH_V2', 'guest_0f8fad5b-d9cb-469f-a165-70867728950e')).toBe(85);
    expect(rolloutBucket('PLP_CONTINUOUS_SCROLL', 'guest_0f8fad5b-d9cb-469f-a165-70867728950e')).toBe(32);
  });

  it('tells the storefront the value of the flags it acts on, and only those', () => {
    expect(storefrontFlags({ NODE_ENV: 'production' })).toEqual({ PLP_CONTINUOUS_SCROLL: 'off', HOME_FEED_ENABLED: 'off' });
    expect(storefrontFlags({ NODE_ENV: 'production', PLP_CONTINUOUS_SCROLL: '10', HOME_FEED_ENABLED: 'on', SEARCH_HINGLISH_V2: 'on' })).toEqual({
      PLP_CONTINUOUS_SCROLL: 10,
      HOME_FEED_ENABLED: 'on',
    });
    expect(storefrontFlags({ NODE_ENV: 'development' })).toEqual({ PLP_CONTINUOUS_SCROLL: 'on', HOME_FEED_ENABLED: 'on' });
  });

  it('puts a visitor in the same bucket every time, and a visitor with no id last', () => {
    expect(fnv1a('')).toBe(0x811c9dc5);
    expect(fnv1a('a')).toBe(0xe40c292c);
    const bucket = rolloutBucket('SEARCH_HINGLISH_V2', 'guest_abc');
    expect(rolloutBucket('SEARCH_HINGLISH_V2', 'guest_abc')).toBe(bucket);
    expect(bucket).toBeGreaterThanOrEqual(0);
    expect(bucket).toBeLessThan(100);
    expect(rolloutBucket('SEARCH_HINGLISH_V2', undefined)).toBe(99);
    expect(isFlagOn(99, 'X', undefined)).toBe(false);
    expect(isFlagOn(50, 'X', null)).toBe(false);
  });

  it('gives roughly the stated share of visitors the feature, independently per flag', () => {
    const visitors = Array.from({ length: 4000 }, (_, i) => `guest_${i}`);
    const share = (pct: number, flag: string) => visitors.filter((v) => isFlagOn(pct, flag, v)).length / visitors.length;
    expect(share(10, 'SEARCH_HINGLISH_V2')).toBeGreaterThan(0.07);
    expect(share(10, 'SEARCH_HINGLISH_V2')).toBeLessThan(0.13);
    expect(share(50, 'PLP_CONTINUOUS_SCROLL')).toBeGreaterThan(0.45);
    expect(share(50, 'PLP_CONTINUOUS_SCROLL')).toBeLessThan(0.55);
    const inBoth = visitors.filter((v) => isFlagOn(50, 'A', v) && isFlagOn(50, 'B', v)).length / visitors.length;
    expect(inBoth).toBeGreaterThan(0.2);
    expect(inBoth).toBeLessThan(0.3);
    // A visitor in the 10% group stays in when the share grows.
    expect(visitors.filter((v) => isFlagOn(10, 'F', v)).every((v) => isFlagOn(50, 'F', v))).toBe(true);
  });
});
