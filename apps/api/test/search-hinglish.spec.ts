import { describe, expect, it, vi } from 'vitest';
import { loadSnapshot } from '../scripts/search/golden/catalogue-snapshot';
import { termMatcher } from '../scripts/search/golden/golden-score';
import { ProductRetrievalService, sortHits, STRICT_SORT_WINDOW } from '../src/modules/search/engines/product-retrieval.service';
import { relatedFor } from '../src/modules/search/search-recovery';
import {
  HINGLISH_REWRITES,
  HINGLISH_RELATED,
  hinglishRelatedFor,
  parseHinglishIntent,
  RETURN_GIFT_MAX_PRICE,
  rewriteHinglishWords,
} from '../src/modules/search/text/hinglish-intent';
import { planQuery } from '../src/modules/search/text/query-plan';
import { normalizeQuery } from '../src/modules/search/text/search-normalize';

const on = { hinglishV2: true };
const plan = (q: string) => planQuery(normalizeQuery(q), {}, null, on);
const planOff = (q: string) => planQuery(normalizeQuery(q), {}, null, { hinglishV2: false });

describe('budget', () => {
  it('reads a bare amount with a currency mark as a ceiling', () => {
    expect(plan('500 rs gift').filters.maxPrice).toBe(500);
    expect(plan('rs 500 gift').filters.maxPrice).toBe(500);
    expect(plan('₹500 gift').filters.maxPrice).toBe(500);
    expect(plan('gift 300/-').filters.maxPrice).toBe(300);
    expect(plan('500 rupaye ka khilona').filters.maxPrice).toBe(500);
  });

  it('reads amounts written with a comma or a k', () => {
    expect(plan('bhatije ke liye gift 1,000 tak').filters.maxPrice).toBe(1000);
    expect(plan('rc car under 1k').filters.maxPrice).toBe(1000);
    expect(plan('doll under 1,500').filters.maxPrice).toBe(1500);
    // The comma fix is in the normaliser, so it holds with the pipeline off too.
    expect(planOff('doll under 1,500').filters.maxPrice).toBe(1500);
  });

  it('does not mistake a scale, a count or an age for a price', () => {
    expect(plan('1:24 car').filters.maxPrice).toBeUndefined();
    expect(plan('puzzle 500 pieces').filters.maxPrice).toBeUndefined();
    expect(plan('5 saal ki gudiya').filters.maxPrice).toBeUndefined();
    expect(plan('10 rs').filters.maxPrice).toBeUndefined();
  });

  it('keeps an explicit ceiling over a bare amount', () => {
    const p = plan('gift under 300 rs 500');
    expect(p.filters.maxPrice).toBe(300);
  });

  it('turns "sasta" and friends into lowest price first, without overriding a chosen sort', () => {
    for (const q of ['sasta rc car', 'cheap rc car', 'sabse sasta rc car', 'rc car kam daam', 'budget rc car']) {
      const p = plan(q);
      expect(p.filters.sort, q).toBe('price_asc');
      expect(p.text, q).toBe('rc car');
      expect(p.intent?.labels, q).toContain('Lowest price first');
    }
    const chosen = planQuery('sasta rc car', { sort: 'rating' }, null, on);
    expect(chosen.filters.sort).toBe('rating');
  });
});

describe('age', () => {
  it.each([
    ['dedh saal ke bacche ke liye khilona', 18, 23],
    ['dhai saal ka baccha', 30, 35],
    ['newborn toys', 0, 3],
    ['new born baby toys', 0, 3],
    ['infant toys', 0, 12],
    ['toddler toys', 12, 36],
    ['teen gifts', 156, 216],
    ['stem toys 8+', 96, 216],
    ['toys 8 plus', 96, 216],
    ['5 saal se upar ke khilone', 60, 216],
  ])('%s', (q, min, max) => {
    const p = plan(q);
    expect(p.filters.ageMin).toBe(min);
    expect(p.filters.ageMax).toBe(max);
  });

  it('still reads the ages the old reader knew', () => {
    expect(plan('gift for 5 saal ki ladki').filters).toMatchObject({ ageMin: 60, ageMax: 71 });
    expect(plan('puzzle for 3 year old').filters).toMatchObject({ ageMin: 36, ageMax: 47 });
    expect(plan('toys 3-5 years').filters).toMatchObject({ ageMin: 36, ageMax: 71 });
  });

  it('keeps the plus that marks an age and drops every other plus', () => {
    expect(normalizeQuery('stem toys 8+')).toBe('stem toys 8+');
    expect(normalizeQuery('rc+cars')).toBe('rc cars');
    expect(normalizeQuery('5+5 game')).toBe('5 5 game');
  });
});

describe('occasions and gifts', () => {
  it('reads a return gift as a low price cap unless the shopper names a budget', () => {
    const a = plan('bday return gift');
    expect(a.filters.maxPrice).toBe(RETURN_GIFT_MAX_PRICE);
    expect(a.text).toBe('');
    expect(a.intent?.occasion).toBe('return_gift');
    expect(a.intent?.labels).toEqual(expect.arrayContaining([`Return gifts under ₹${RETURN_GIFT_MAX_PRICE}`, 'Birthday']));

    const b = plan('return gifts under 100');
    expect(b.filters.maxPrice).toBe(100);
    expect(b.intent?.labels).toContain('Return gifts');

    expect(plan('return gifts pack of 12').text).toBe('pack 12');
  });

  it.each([
    ['bday gift', 'birthday'],
    ["b'day gift", 'birthday'],
    ['janamdin ka tohfa', 'birthday'],
    ['rakhi gift for bhai', 'rakhi'],
    ['raksha bandhan gift', 'rakhi'],
    ['diwali gift for kids', 'diwali'],
    ['holi gift', 'holi'],
    ['christmas gift', 'christmas'],
    ['xmas gift', 'christmas'],
    ["children's day gift", 'childrens_day'],
  ])('%s is a %s gift with nothing left to match as text', (q, occasion) => {
    const p = plan(q);
    expect(p.intent?.occasion).toBe(occasion);
    expect(p.intent?.gift).toBe(true);
    expect(p.text).toBe('');
  });

  it('treats "gift" as a reason to shop, not a product word', () => {
    expect(plan('500 ke andar gift')).toMatchObject({ text: '', filters: { maxPrice: 500 } });
    expect(plan('gift for 5 year old girl')).toMatchObject({ text: '', filters: { ageMin: 60, ageMax: 71 } });
    expect(plan('unicorn gift under 1000')).toMatchObject({ text: 'unicorn', filters: { maxPrice: 1000 } });
    expect(plan('ladki ke liye gift').intent?.labels).toContain('Gift ideas');
  });

  it('keeps the product word when an occasion comes with one', () => {
    expect(plan('birthday doll').text).toBe('doll');
    expect(plan('birthday doll').intent?.labels).toContain('Birthday');
  });

  it('treats a festival next to a product word as part of the product, not as a reason to shop', () => {
    for (const q of ['christmas tree', 'holi pichkari', 'diwali lights', 'holi colours under 200']) {
      const p = plan(q);
      expect(p.text, q).toContain(q.split(' ')[0]);
      expect(p.intent?.labels ?? [], q).not.toContain('Gift ideas');
      expect(p.intent?.gift, q).toBeFalsy();
    }
    expect(plan('holi colours under 200').filters.maxPrice).toBe(200);
    expect(plan('christmas tree').intent).toBeNull();
  });

  it('searches a festival typed alone as a word, instead of answering with the whole shop', () => {
    expect(plan('rakhi').text).toBe('rakhi');
    expect(plan('rakhi').intent).toBeNull();
  });

  it('still reads a festival as the occasion when a present is asked for, or nothing else is named', () => {
    expect(plan('rakhi gift for bhai')).toMatchObject({ text: '', intent: { occasion: 'rakhi', gift: true } });
    expect(plan('diwali gift').intent?.labels).toContain('Diwali');
    expect(plan('diwali under 500')).toMatchObject({ text: '', intent: { occasion: 'diwali' } });
    expect(plan('diwali under 500').filters.maxPrice).toBe(500);
  });
});

describe('words that only look like intent (found in review)', () => {
  it('does not find "rs" inside a word', () => {
    // "cars 500" was read as "ca" under ₹500.
    for (const q of ['cars 500', 'avengers 100 piece puzzle', 'markers 24 colours', 'superheroes rs500x']) {
      const p = plan(q);
      expect(p.filters.maxPrice, q).toBeUndefined();
    }
    expect(plan('cars 500').text).toBe('cars 500');
    expect(plan('avengers 100 piece puzzle').text).toContain('avengers');
    expect(plan('markers 24 colours').text).toContain('markers');
    // The real thing still works, at either end and after another number.
    expect(plan('cars rs 500').filters.maxPrice).toBe(500);
    expect(plan('cars 500rs').filters.maxPrice).toBe(500);
    expect(plan('cars Rs.500').filters.maxPrice).toBe(500);
  });

  it('reads "teen saal" as three years, not as a teenager', () => {
    const p = plan('teen saal ke bacche ke liye khilona');
    expect(p.filters.ageMin).toBe(36);
    expect(p.filters.ageMax).toBeLessThan(60);
    expect(plan('do saal ki bacchi ke liye doll').filters.ageMin).toBe(24);
    expect(plan('paanch saal ke bacche ke liye gift').filters.ageMin).toBe(60);
    // "teen pahiya cycle" is a tricycle: no age at all.
    expect(plan('teen pahiya cycle').filters.ageMin).toBeUndefined();
    expect(plan('teen pahiya cycle').text).toContain('teen');
  });

  it('reads "k" as thousand only where a budget is named', () => {
    expect(plan('drone 4k camera').filters.maxPrice).toBeUndefined();
    expect(plan('drone 4k camera').text).toBe('drone 4k camera');
    expect(plan('drone under 4k').filters.maxPrice).toBe(4000);
    expect(plan('gift 2k tak').filters.maxPrice).toBe(2000);
    expect(plan('rc car budget 3k').filters.maxPrice).toBe(3000);
  });

  it('does not read a count of things as an age', () => {
    expect(plan('puzzle 10+ pieces').filters.ageMin).toBeUndefined();
    expect(plan('uno 2+ players').filters.ageMin).toBeUndefined();
    expect(plan('blocks 3 plus').filters.ageMin).toBe(36);
  });
});

describe('who it is for', () => {
  it('records boy / girl words and relations, and never turns them into a filter or a sort', () => {
    for (const [q, audience] of [
      ['ladki ke liye gift', 'girl'],
      ['ladko ke liye bandook', 'boy'],
      ['gift for bhanji', 'girl'],
      ['bhatije ke liye gift', 'boy'],
      ['beti ke liye doll', 'girl'],
      ['toys for boys', 'boy'],
    ] as const) {
      const p = plan(q);
      expect(p.intent?.audience ?? parseHinglishIntent(q).audience, q).toBe(audience);
      expect(Object.keys(p.filters), q).toEqual([]);
    }
  });

  it('takes the word out of the text match but keeps the product', () => {
    expect(plan('ladko ke liye bandook').text).toBe('bandook');
    expect(plan('doll for girls').text).toBe('doll');
    expect(plan('beti ke liye doll').text).toBe('doll');
  });

  it('a relation means a present; a bare boy / girl word does not', () => {
    expect(parseHinglishIntent('bhanji ke liye kuch').gift).toBe(true);
    expect(parseHinglishIntent('doll for girls').gift).toBeUndefined();
  });

  it('searches a lone boy / girl word as a word instead of answering with everything', () => {
    expect(plan('girls').text).toBe('girls');
    expect(plan('boys').text).toBe('boys');
  });
});

describe('filler and Hinglish product words', () => {
  it('searches by the filters alone when only filler is left', () => {
    expect(plan('5 saal ke bacche ke liye khilona')).toMatchObject({ text: '', filters: { ageMin: 60, ageMax: 71 } });
    expect(plan('2 saal ke baccha ke liye khilone')).toMatchObject({ text: '', filters: { ageMin: 24, ageMax: 35 } });
    expect(plan('toys under 299')).toMatchObject({ text: '', filters: { maxPrice: 299 } });
  });

  it('still searches a bare generic word when nothing else was understood', () => {
    expect(plan('toys').text).toBe('toys');
    expect(plan('khilona').text).toBe('khilona');
  });

  it('drops size and politeness words only while a product word remains', () => {
    expect(plan('chhota bhalu').text).toBe('bhalu');
    expect(plan('mujhe ek accha robot chahiye').text).toBe('robot');
    expect(plan('chota').text).toBe('chota');
  });

  it('does not search for the word "adults" (names say "for Kids & Adults")', () => {
    expect(plan('gun for adults').text).toBe('gun');
    expect(plan('board game for adults').text).toBe('board game');
  });

  it('rewrites Hinglish words the catalogue names in English', () => {
    expect(rewriteHinglishWords('remote wala jahaj')).toBe('remote wala plane');
    expect(plan('bandar ka khilona').text).toBe('monkey');
    expect(plan('haathi soft toy').text).toBe('elephant soft');
  });

  it('never points a rewrite or a suggestion at something the catalogue cannot find', () => {
    const snapshot = loadSnapshot();
    const names = [...snapshot.products.map((p) => p.name), ...snapshot.categories.map((c) => c.name), ...snapshot.subcategories.map((s) => s.name)];
    const finds = (phrase: string) => names.some((name) => phrase.split(' ').every((word) => termMatcher(word).test(name)));
    const deadRewrites = Object.entries(HINGLISH_REWRITES).filter(([, to]) => !finds(to)).map(([from, to]) => `${from} -> ${to}`);
    const deadSuggestions = Object.entries(HINGLISH_RELATED).flatMap(([from, list]) => list.filter((to) => !finds(to)).map((to) => `${from} -> ${to}`));
    expect(deadRewrites).toEqual([]);
    expect(deadSuggestions).toEqual([]);
  });

  it('never rewrites a word the catalogue itself uses', () => {
    const names = loadSnapshot().products.map((p) => p.name);
    const used = Object.keys(HINGLISH_REWRITES).filter((word) => names.some((name) => termMatcher(word).test(name)));
    expect(used).toEqual([]);
  });
});

describe('things the shop does not stock', () => {
  it('points to the closest things it does, on whole words only', () => {
    expect(hinglishRelatedFor('pichkari')).toEqual(['toy gun', 'bubble gun']);
    expect(hinglishRelatedFor('holi water gun')).toEqual(['toy gun', 'bubble gun']);
    expect(hinglishRelatedFor('bheem')).toEqual(['action figure', 'soft toy']);
    expect(hinglishRelatedFor('pencil box')).toEqual(['drawing', 'clay']);
    expect(hinglishRelatedFor('kitesurfing')).toEqual([]);
    expect(hinglishRelatedFor('rc car')).toEqual([]);
  });

  it('uses the Hinglish list only with that pipeline on, and the reviewed list first', () => {
    expect(relatedFor('pichkari', true)).toEqual(['toy gun', 'bubble gun']);
    expect(relatedFor('pichkari', false)).toEqual([]);
    expect(relatedFor('hot wheels', true)).toEqual(relatedFor('hot wheels', false));
    expect(relatedFor('hot wheels', false).length).toBeGreaterThan(0);
  });
});

describe('with the pipeline off, nothing here applies', () => {
  it.each(['sasta rc car', 'bday return gift', 'ladki ke liye gift', '500 rs gift', 'newborn toys', 'chhota bhalu', 'bandar'])('%s', (q) => {
    const p = planOff(q);
    expect(p.filters.sort).toBeUndefined();
    expect(p.filters.maxPrice).toBeUndefined();
    expect(p.filters.ageMin).toBeUndefined();
    expect(p.intent).toBeNull();
    expect(p.text.length).toBeGreaterThan(0);
  });
});

describe('a requested sort is a real sort', () => {
  it('orders by the rule and keeps the engine order between equals', () => {
    const hits = [
      { id: 'a', basePrice: 806 },
      { id: 'b', basePrice: 358 },
      { id: 'c', basePrice: 472 },
      { id: 'd', basePrice: 358 },
      { id: 'e' },
    ];
    expect(sortHits(hits, ['basePrice:asc']).map((h) => h.id)).toEqual(['b', 'd', 'c', 'a', 'e']);
    expect(sortHits(hits, ['basePrice:desc']).map((h) => h.id)).toEqual(['a', 'c', 'b', 'd', 'e']);
    const discount = [
      { id: 'x', hasDiscount: false, basePrice: 100 },
      { id: 'y', hasDiscount: true, basePrice: 300 },
      { id: 'z', hasDiscount: true, basePrice: 200 },
    ];
    expect(sortHits(discount, ['hasDiscount:desc', 'basePrice:asc']).map((h) => h.id)).toEqual(['z', 'y', 'x']);
  });

  function retrievalWith(hits: Array<Record<string, unknown>>) {
    const gateway = {
      enabled: true,
      isReady: vi.fn(async () => true),
      search: vi.fn(async (_i: string, _q: string, opts: { limit: number; offset: number }) => ({
        hits: hits.slice(opts.offset, opts.offset + opts.limit),
        total: hits.length + 7, // the engine's total is an estimate
        processingTimeMs: 1,
        facetDistribution: {},
      })),
    };
    return { svc: new ProductRetrievalService(gateway as never, {} as never, {} as never), gateway };
  }
  const tiered = [
    { id: 'dear-but-close', basePrice: 806 },
    { id: 'cheapest', basePrice: 358 },
    { id: 'mid', basePrice: 472 },
    { id: 'cheap', basePrice: 430 },
  ];

  it('reads every match once and pages through its own order', async () => {
    const { svc, gateway } = retrievalWith(tiered);
    const request = { text: 'rc car', filters: { sort: 'price_asc' as const }, limit: 2, strictSort: true };
    const page1 = await svc.retrieve({ ...request, offset: 0 });
    const page2 = await svc.retrieve({ ...request, offset: 2 });
    expect(page1.ids).toEqual(['cheapest', 'cheap']);
    expect(page2.ids).toEqual(['mid', 'dear-but-close']);
    expect(page1.total).toBe(4);
    expect(gateway.search).toHaveBeenCalledWith(expect.anything(), expect.anything(), expect.objectContaining({ limit: STRICT_SORT_WINDOW, offset: 0 }));
  });

  it('leaves the engine order alone without the option, for relevance, and when the index returns no sort fields', async () => {
    const plain = retrievalWith(tiered);
    expect((await plain.svc.retrieve({ text: 'rc car', filters: { sort: 'price_asc' }, limit: 2, offset: 0 })).ids).toEqual(['dear-but-close', 'cheapest']);

    const relevance = retrievalWith(tiered);
    expect((await relevance.svc.retrieve({ text: 'rc car', filters: {}, limit: 2, offset: 0, strictSort: true })).ids).toEqual(['dear-but-close', 'cheapest']);

    // An index still on the old setting returns ids only: nothing to sort by, order unchanged.
    const oldIndex = retrievalWith(tiered.map((h) => ({ id: h.id })));
    expect((await oldIndex.svc.retrieve({ text: 'rc car', filters: { sort: 'price_asc' }, limit: 2, offset: 0, strictSort: true })).ids).toEqual(['dear-but-close', 'cheapest']);
  });

  it('falls back to the engine order when there are more matches than it will sort', async () => {
    const many = Array.from({ length: STRICT_SORT_WINDOW + 5 }, (_, i) => ({ id: `p${i}`, basePrice: 5000 - i }));
    const { svc, gateway } = retrievalWith(many);
    const res = await svc.retrieve({ text: 'toy', filters: { sort: 'price_asc' }, limit: 3, offset: 0, strictSort: true });
    expect(res.ids).toEqual(['p0', 'p1', 'p2']);
    expect(gateway.search).toHaveBeenCalledTimes(2);
  });
});

describe('found by the blind holdout (26 Nov 2026)', () => {
  it('reads a price range written without a currency mark', () => {
    expect(plan('soft toys between 200 and 400').filters).toMatchObject({ minPrice: 200, maxPrice: 400 });
    expect(plan('soft toys between 200 and 400').text).toBe('soft');
    expect(plan('gift 300 se 600 tak').filters).toMatchObject({ minPrice: 300, maxPrice: 600 });
    // Not a range: a scale, and a count.
    expect(plan('car 1:24 and 1:32').filters.maxPrice).toBeUndefined();
    expect(plan('between friends board game').filters.maxPrice).toBeUndefined();
  });

  it('keeps a long spoken sentence whole: the budget is its last word', () => {
    const p = plan('janamdin ka gift 6 saal ke ladke ke liye 800 tak');
    expect(p.filters).toMatchObject({ maxPrice: 800, ageMin: 72 });
    expect(p.text).toBe('');
  });

  it('takes an English relation word for a relation only where the sentence says so', () => {
    // A name, not a son.
    expect(plan('son goku')).toMatchObject({ text: 'son goku', intent: null });
    expect(plan('sister location figure').text).toContain('sister');
    // A relation.
    for (const q of ['gift for my son 5 years', 'toys for brother', 'sister ke liye doll', 'gift son', 'my little daughter doll']) {
      expect(plan(q).intent?.gift, q).toBe(true);
      expect(plan(q).text, q).not.toMatch(/\b(?:son|brother|sister|daughter|my|for)\b/);
    }
    expect(plan('gift for my son 5 years')).toMatchObject({ text: '', intent: { audience: 'boy' } });
    // Hindi relation words need no such context.
    expect(plan('bhai ke liye car').intent?.gift).toBe(true);
  });

  it('reads ghar, pani and kichan as the words the catalogue uses, and shows them that way', () => {
    expect(plan('gudiya ka ghar').text).toContain('house');
    // ("bandook" is one of the older index synonyms for gun, so it stays as typed here.)
    expect(plan('pani wali bandook').text).toBe('water bandook');
    const p = plan('kichan trolly');
    expect(p.text).toBe('kitchen trolly');
    // "Showing results for …" is built from this: it must not say "kichan".
    expect(p.latin).toBe('kitchen trolly');
    expect(planOff('kichan trolly').latin).toBe('kichan trolly');
  });
});

describe('found by the second review (26 Nov 2026)', () => {
  it('does not read an age range or a count as a price range', () => {
    for (const q of ['toys between 10 and 12 years', 'puzzle between 500 and 1000 pieces', 'car between 50 and 100 cm', 'game between 10 and 20 players']) {
      const p = plan(q);
      expect(p.filters.minPrice, q).toBeUndefined();
      expect(p.filters.maxPrice, q).toBeUndefined();
    }
    // A real one still is.
    expect(plan('toys between 200 and 400').filters).toMatchObject({ minPrice: 200, maxPrice: 400 });
    expect(plan('toys between 200 and 400 rs').filters).toMatchObject({ minPrice: 200, maxPrice: 400 });
  });

  it('takes the size word with the relation it describes', () => {
    const p = plan('big brother gift');
    expect(p.text).toBe('');
    expect(p.intent).toMatchObject({ gift: true, audience: 'boy' });
    expect(plan('gift for little sister').text).toBe('');
    // A size word on a product stays.
    expect(plan('big teddy bear').text).toBe('big teddy bear');
  });
});
