import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  loadSnapshot,
  snapshotSha256,
  snapshotToDocument,
  snapshotVocabularySources,
  type SnapshotMeta,
} from '../scripts/search/golden/catalogue-snapshot';
import {
  isRelevant,
  scoreQuery,
  summarize,
  summarizeByGroup,
  termMatcher,
  type GoldenQuery,
  type Observation,
  type ScoredProduct,
} from '../scripts/search/golden/golden-score';
import { validateGoldenSet } from '../scripts/search/golden/golden-validate';
import { SearchVocabularyService, type VocabularySources } from '../src/modules/search/engines/search-vocabulary.service';
import { planQuery } from '../src/modules/search/text/query-plan';
import { HIGH_CONFIDENCE } from '../src/modules/search/text/spell-corrector';

const DIR = resolve(__dirname, 'search');
const golden = JSON.parse(readFileSync(resolve(DIR, 'golden-queries.json'), 'utf8')) as GoldenQuery[];

const product = (over: Partial<ScoredProduct> = {}): ScoredProduct => ({
  id: over.id ?? 'p1',
  name: 'Remote Control Car for Kids',
  price: 499,
  ageMin: 36,
  ageMax: 96,
  categorySlug: 'remote-control-rc',
  subcategorySlug: 'remote-control-cars',
  ...over,
});

const observed = (over: Partial<Observation> = {}): Observation => ({
  total: over.products?.length ?? 1,
  products: [product()],
  correction: null,
  relaxed: false,
  related: [],
  engine: 'meilisearch',
  degraded: false,
  ms: 1,
  ...over,
});

const query = (over: Partial<GoldenQuery>): GoldenQuery => ({
  id: 'q',
  q: 'rc car',
  group: 'catalogue',
  expect: { type: 'mustContainTerm', terms: ['car'] },
  source: 'test',
  ...over,
});

describe('golden set: the file itself', () => {
  it('is well formed', () => {
    expect(validateGoldenSet(golden)).toEqual([]);
  });

  it('rejects the mistakes that would quietly weaken a query', () => {
    const base = { id: 'x', q: 'car', group: 'catalogue', source: 'test', expect: { type: 'mustContainTerm', terms: ['car'] } };
    const problemsOf = (over: Record<string, unknown>) => validateGoldenSet([{ ...base, ...over }]).join(' | ');
    expect(validateGoldenSet([base])).toEqual([]);
    expect(validateGoldenSet({})).toEqual(['the file must be a JSON array']);
    expect(problemsOf({ pined: true })).toMatch(/unknown key "pined"/);
    expect(problemsOf({ surface: 'autocompelte' })).toMatch(/unknown surface/);
    expect(problemsOf({ group: 'misc' })).toMatch(/unknown group/);
    expect(problemsOf({ id: 'Bad_Id' })).toMatch(/kebab-case/);
    expect(problemsOf({ source: '' })).toMatch(/source is required/);
    expect(problemsOf({ pinned: 'yes' })).toMatch(/pinned must be true or false/);
    expect(problemsOf({ minTotal: -5 })).toMatch(/minTotal/);
    expect(problemsOf({ maxPrice: 0 })).toMatch(/maxPrice/);
    expect(problemsOf({ ageMonths: [24, 12] })).toMatch(/ageMonths/);
    expect(problemsOf({ pinned: true, step: 'A2' })).toMatch(/cannot be waiting/);
    expect(problemsOf({ expect: { type: 'mustContainTerm', terms: 'car' } })).toMatch(/terms must be a non-empty list/);
    expect(problemsOf({ expect: { type: 'mustContainTerm', terms: ['re:'] } })).toMatch(/matches everything/);
    expect(problemsOf({ expect: { type: 'mustContainTerm', terms: ['re:('] } })).toMatch(/not a valid pattern/);
    expect(problemsOf({ expect: { type: 'mustContainTerm', terms: ['car'], categories: ['diecast'] } })).toMatch(/does not belong/);
    expect(problemsOf({ expect: { type: 'mustReturnCategory', categories: [] } })).toMatch(/categories must be/);
    expect(problemsOf({ expect: { type: 'mustCorrectTo', corrected: ' ' } })).toMatch(/corrected is required/);
    expect(problemsOf({ expect: { type: 'mustFindSomething' } })).toMatch(/unknown expectation type/);
    expect(problemsOf({ expect: { type: 'honestZero' }, minTotal: 5 })).toMatch(/only apply to queries that expect products/);
    expect(validateGoldenSet([base, base]).join(' | ')).toMatch(/duplicate id/);
    expect(validateGoldenSet([base, { ...base, id: 'y' }]).join(' | ')).toMatch(/duplicate query text/);
    // The same text may be scored on the results page and in the dropdown.
    expect(validateGoldenSet([base, { ...base, id: 'y', surface: 'autocomplete' }])).toEqual([]);
  });

  it('holds the agreed coverage', () => {
    expect(golden.length).toBeGreaterThanOrEqual(80);
    const count = (group: string) => golden.filter((q) => q.group === group).length;
    expect(count('hindi-script')).toBeGreaterThanOrEqual(9);
    expect(count('hinglish')).toBeGreaterThanOrEqual(15);
    expect(count('brand-not-carried')).toBeGreaterThanOrEqual(4);
    expect(count('honest-zero')).toBeGreaterThanOrEqual(3);
  });

  it('pins the queries the owner measured as working', () => {
    const pinned = golden.filter((q) => q.pinned).map((q) => q.q);
    expect(pinned).toEqual(expect.arrayContaining(['remote wali gadi', 'puzle', 'gudiya', 'kichen']));
  });

  it('only names categories that exist in the snapshot', () => {
    const snapshot = loadSnapshot();
    const slugs = new Set([...snapshot.categories, ...snapshot.subcategories].map((t) => t.slug));
    const unknown = golden.flatMap((q) =>
      'categories' in q.expect && q.expect.categories ? q.expect.categories.filter((s) => s !== '*' && !slugs.has(s)) : [],
    );
    expect(unknown).toEqual([]);
  });

  it('never expects products the catalogue cannot supply', () => {
    // A query that asks for a term or category must have at least one
    // product that could satisfy it, or the label is wrong, not the engine.
    const scored = loadSnapshot().products.map((p): ScoredProduct => {
      const d = snapshotToDocument(p);
      return { id: d.id, name: d.name, price: d.basePrice, ageMin: d.ageMin, ageMax: d.ageMax, categorySlug: d.categorySlug, subcategorySlug: d.subcategorySlug };
    });
    const impossible = golden
      .filter((q) => q.expect.type === 'mustContainTerm' || q.expect.type === 'mustReturnCategory' || q.expect.type === 'mustCorrectTo')
      .filter((q) => scored.filter((p) => isRelevant(q, p)).length < Math.min(q.minTotal ?? 1, 5))
      .map((q) => q.id);
    expect(impossible).toEqual([]);
  });
});

describe('golden set: the catalogue snapshot', () => {
  it('matches its recorded hash and counts', () => {
    const meta = JSON.parse(readFileSync(resolve(DIR, 'catalogue-snapshot.meta.json'), 'utf8')) as SnapshotMeta;
    const snapshot = loadSnapshot();
    expect(snapshotSha256()).toBe(meta.sha256);
    expect(snapshot.products.length).toBe(meta.products);
    expect(new Set(snapshot.products.map((p) => p.id)).size).toBe(meta.products);
  });

  it('holds public catalogue fields only', () => {
    const allowed = new Set([
      'id', 'slug', 'name', 'brandId', 'brandName', 'brandSlug', 'categoryId', 'categoryName', 'categorySlug',
      'subcategoryId', 'subcategoryName', 'subcategorySlug', 'sellingPrice', 'mrp', 'inStock', 'featured',
      'averageRating', 'reviewCount', 'ageMin', 'ageMax', 'mpn', 'updatedAt',
    ]);
    const extra = new Set(loadSnapshot().products.flatMap((p) => Object.keys(p).filter((k) => !allowed.has(k))));
    expect([...extra]).toEqual([]);
  });
});

describe('golden set: scoring rules', () => {
  it('matches terms on word boundaries, with plurals, not inside other words', () => {
    expect(termMatcher('car').test('Racing Cars Set')).toBe(true);
    expect(termMatcher('car').test('Cartoon Bus')).toBe(false);
    expect(termMatcher('cycle').test('Die Cast Motorcycle')).toBe(false);
    expect(termMatcher('demon slayer').test('Nezuko Demon-Slayer Figure')).toBe(true);
    expect(termMatcher('re:1\\s?:\\s?24').test('Coupe 1:24 Scale')).toBe(true);
  });

  it('counts a product as relevant only inside the price and age the query asked for', () => {
    const q = query({ maxPrice: 300, ageMonths: [12, 23] });
    expect(isRelevant(q, product({ price: 299, ageMin: 12, ageMax: 36 }))).toBe(true);
    expect(isRelevant(q, product({ price: 301, ageMin: 12, ageMax: 36 }))).toBe(false);
    expect(isRelevant(q, product({ price: 299, ageMin: 36, ageMax: 96 }))).toBe(false);
    expect(isRelevant(q, product({ price: 299, ageMin: null, ageMax: null }))).toBe(true);
    expect(isRelevant(q, product({ price: 300, ageMin: 0, ageMax: 12 }))).toBe(true);
  });

  it('matches a category or a subcategory slug, and nothing else unless the query says any toy', () => {
    const inCat = (categories: string[]) => query({ expect: { type: 'mustReturnCategory', categories } });
    expect(isRelevant(inCat(['remote-control-rc']), product())).toBe(true);
    expect(isRelevant(inCat(['remote-control-cars']), product())).toBe(true);
    expect(isRelevant(inCat(['diecast']), product())).toBe(false);
    expect(isRelevant(inCat(['*']), product({ categorySlug: null, subcategorySlug: null }))).toBe(true);
  });

  it('fails when any of the first five breaks the price or age the shopper stated', () => {
    const cheap = query({ maxPrice: 500 });
    const mixed = [product({ id: 'a', price: 450 }), product({ id: 'b', price: 1999 })];
    expect(scoreQuery(cheap, observed({ products: mixed })).reason).toMatch(/at Rs 1999, over the Rs 500 asked for/);
    expect(scoreQuery(cheap, observed({ products: [mixed[0]!] })).pass).toBe(true);
    const toddler = query({ ageMonths: [12, 23] });
    const teen = [product({ id: 'a', ageMin: 12, ageMax: 36 }), product({ id: 'b', ageMin: 96, ageMax: 216 })];
    expect(scoreQuery(toddler, observed({ products: teen })).reason).toMatch(/rated 96-216 months/);
    // The sixth product is not part of the promise.
    const five = Array.from({ length: 5 }, (_, i) => product({ id: `ok${i}`, price: 100 }));
    expect(scoreQuery(cheap, observed({ products: [...five, product({ id: 'late', price: 9999 })] })).pass).toBe(true);
  });

  it('passes on a relevant product in the top 5 and records its rank', () => {
    const products = [product({ id: 'a', name: 'Doll' }), product({ id: 'b', name: 'Bus' }), product({ id: 'c' })];
    const r = scoreQuery(query({}), observed({ products }));
    expect(r.pass).toBe(true);
    expect(r.firstRelevantRank).toBe(3);
  });

  it('draws the line exactly between the fifth and the sixth result', () => {
    const filler = (n: number) => Array.from({ length: n }, (_, i) => product({ id: `f${i}`, name: 'Doll' }));
    const fifth = scoreQuery(query({}), observed({ products: [...filler(4), product({ id: 'hit' })] }));
    expect(fifth.pass).toBe(true);
    expect(fifth.hit5).toBe(true);
    expect(fifth.firstRelevantRank).toBe(5);
    const sixth = scoreQuery(query({}), observed({ products: [...filler(5), product({ id: 'hit' })] }));
    expect(sixth.pass).toBe(false);
    expect(sixth.hit5).toBe(false);
    expect(sixth.firstRelevantRank).toBe(6);
    expect(sixth.reason).toBe('nothing relevant in the top 5');
  });

  it('treats a relaxed answer as a failure only when the query must be understood whole', () => {
    expect(scoreQuery(query({}), observed({ relaxed: true })).pass).toBe(true);
    expect(scoreQuery(query({ clean: true }), observed({ relaxed: true })).reason).toMatch(/partial/);
  });

  it('fails a broad request that only finds a handful', () => {
    const q = query({ expect: { type: 'mustReturnCategory', categories: ['*'] }, minTotal: 20 });
    expect(scoreQuery(q, observed({ total: 8 })).reason).toMatch(/only 8 results/);
    expect(scoreQuery(q, observed({ total: 302 })).pass).toBe(true);
  });

  it('needs the expected correction, and relevant results when terms are given', () => {
    const q = query({ q: 'tedy ber', expect: { type: 'mustCorrectTo', corrected: 'teddy bear', terms: ['teddy'] } });
    const teddy = [product({ name: 'Teddy Bear Soft Toy' })];
    expect(scoreQuery(q, observed({ products: teddy, correction: { mode: 'auto', corrected: 'Teddy  Bear' } })).pass).toBe(true);
    expect(scoreQuery(q, observed({ products: teddy })).reason).toBe('no correction offered');
    expect(scoreQuery(q, observed({ products: [], total: 0, correction: { mode: 'suggest', corrected: 'teddy bear' } })).reason).toMatch(/not relevant/);
    expect(scoreQuery(q, observed({ products: teddy, correction: { mode: 'auto', corrected: 'tidy beer' } })).reason).toMatch(/expected "teddy bear"/);
  });

  it('accepts a not-stocked query only with a related suggestion and no silent swap', () => {
    const q = query({ q: 'hot wheels', expect: { type: 'zeroWithRelated' } });
    expect(scoreQuery(q, observed({ products: [], total: 0, related: ['die cast car'] })).pass).toBe(true);
    expect(scoreQuery(q, observed({ products: [], total: 0 })).reason).toMatch(/dead end/);
    expect(scoreQuery(q, observed({ related: ['die cast car'], correction: { mode: 'auto', corrected: 'hot wheel' } })).pass).toBe(false);
  });

  it('keeps an honest zero honest', () => {
    const q = query({ q: 'adult', expect: { type: 'honestZero' } });
    expect(scoreQuery(q, observed({ products: [], total: 0 })).pass).toBe(true);
    expect(scoreQuery(q, observed({})).reason).toMatch(/showed 1 results/);
    const swapped = observed({ products: [], total: 0, correction: { mode: 'auto', corrected: 'adults' } });
    expect(scoreQuery(q, swapped).reason).toMatch(/auto-corrected/);
  });

  it('fails a must-not-show query when a banned name is anywhere in the top 10, not below it', () => {
    const q = query({ q: 'ferrari', expect: { type: 'mustNotContain', terms: ['lamborghini'] } });
    const others = (n: number) => Array.from({ length: n }, (_, i) => product({ id: `o${i}`, name: 'Die Cast Bus' }));
    const banned = product({ id: 'bad', name: 'Lamborghini Die Cast' });
    expect(scoreQuery(q, observed({ products: [banned] })).pass).toBe(false);
    expect(scoreQuery(q, observed({ products: [...others(9), banned] })).pass).toBe(false);
    expect(scoreQuery(q, observed({ products: [...others(10), banned] })).pass).toBe(true);
    expect(scoreQuery(q, observed({ products: [], total: 0 })).pass).toBe(true);
  });

  it('fails an identifier that was auto-corrected, and any answer from the fallback engine', () => {
    const q = query({ noCorrection: true });
    expect(scoreQuery(q, observed({ correction: { mode: 'auto', corrected: 'cat' } })).reason).toMatch(/auto-corrected/);
    expect(scoreQuery(q, observed({ correction: { mode: 'suggest', corrected: 'cat' } })).pass).toBe(true);
    expect(scoreQuery(query({}), observed({ degraded: true })).reason).toMatch(/fallback/);
  });

  it('scores the dropdown on suggested categories as well as products', () => {
    const q = query({ q: 'kichen', surface: 'autocomplete', expect: { type: 'mustContainTerm', terms: ['kitchen'] } });
    expect(scoreQuery(q, observed({ products: [], total: 0, categoryNames: ['Kitchen Sets'] })).pass).toBe(true);
    expect(scoreQuery(q, observed({ products: [], total: 0, categoryNames: ['Dolls'] })).pass).toBe(false);
  });
});

describe('golden set: metrics', () => {
  const queries = [
    query({ id: 'hit-1' }),
    query({ id: 'hit-3' }),
    query({ id: 'zero', q: 'gaadi' }),
    query({ id: 'fixed-typo', q: 'puzle', expect: { type: 'mustCorrectTo', corrected: 'puzzle' } }),
    query({ id: 'bad-fix', q: '1:24 car', noCorrection: true }),
    query({ id: 'brand', q: 'lego', expect: { type: 'zeroWithRelated' } }),
  ];
  const results = [
    scoreQuery(queries[0]!, observed({})),
    scoreQuery(queries[1]!, observed({ products: [product({ name: 'Doll' }), product({ name: 'Bus' }), product({})] })),
    scoreQuery(queries[2]!, observed({ products: [], total: 0 })),
    scoreQuery(queries[3]!, observed({ correction: { mode: 'auto', corrected: 'puzzle' } })),
    scoreQuery(queries[4]!, observed({ correction: { mode: 'auto', corrected: '1:24 cat' } })),
    scoreQuery(queries[5]!, observed({ products: [], total: 0, related: ['building blocks'] })),
  ];

  it('computes zero-result rate, success@5, MRR and auto-correction precision', () => {
    const m = summarize(queries, results);
    expect(m.positives).toBe(5);
    expect(m.zeroResultRate).toBe(0.2);
    // A relevant toy is in the first five for four; the fifth is the zero.
    expect(m.successAt5).toBe(0.8);
    // Only three meet their whole expectation: the auto-corrected identifier does not.
    expect(m.positivePassRate).toBe(0.6);
    // ranks 1, 3, none, 1, 1 over five positives
    expect(m.mrr).toBe(0.667);
    expect(m.autoCorrections).toBe(2);
    expect(m.autoCorrectionPrecision).toBe(0.5);
    expect(m.guardPassRate).toBe(1);
  });

  it('judges an applied correction by where it led, not by its exact spelling', () => {
    const typo = query({ id: 'typo', q: 'tedy ber', expect: { type: 'mustCorrectTo', corrected: 'teddy bear', terms: ['teddy'] } });
    const teddy = [product({ name: 'Teddy Bear Soft Toy' })];
    const partway = scoreQuery(typo, observed({ products: teddy, correction: { mode: 'auto', corrected: 'teddy ber' } }));
    // Not the spelling we want yet, so the query itself still fails...
    expect(partway.pass).toBe(false);
    // ...but the correction took the shopper to teddy bears: it was right.
    expect(summarize([typo], [partway]).autoCorrectionPrecision).toBe(1);
    const astray = scoreQuery(typo, observed({ products: [product({ name: 'Doll' })], correction: { mode: 'auto', corrected: 'tidy beer' } }));
    expect(summarize([typo], [astray]).autoCorrectionPrecision).toBe(0);
  });

  it('counts an automatic correction of a not-stocked brand as a wrong correction', () => {
    const brand = query({ id: 'brand', q: 'ferrari', noCorrection: true, expect: { type: 'mustNotContain', terms: ['lamborghini'] } });
    const swapped = scoreQuery(brand, observed({ products: [], total: 0, correction: { mode: 'auto', corrected: 'ferry' } }));
    expect(summarize([brand], [swapped]).autoCorrectionPrecision).toBe(0);
  });

  it('leaves the dropdown out of MRR and groups metrics by group', () => {
    const dropdown = query({ id: 'drop', group: 'working', surface: 'autocomplete' });
    const page = query({ id: 'page', group: 'catalogue' });
    const scored = [
      scoreQuery(dropdown, observed({ products: [product({ name: 'Doll' }), product({})] })),
      scoreQuery(page, observed({})),
    ];
    expect(summarize([dropdown, page], scored).mrr).toBe(1);
    const groups = summarizeByGroup([dropdown, page], scored);
    expect(Object.keys(groups).sort()).toEqual(['catalogue', 'working']);
    expect(groups.working!.mrr).toBeNull();
    expect(groups.working!.successAt5).toBe(1);
    expect(groups.catalogue!.queries).toBe(1);
  });
});

describe('golden set: working-list queries at the text layer (no engine)', () => {
  class SnapshotVocabulary extends SearchVocabularyService {
    protected override async loadSources(): Promise<VocabularySources> {
      return snapshotVocabularySources(loadSnapshot());
    }
  }
  const vocabulary = new SnapshotVocabulary({} as never, {} as never);

  it('auto-corrects puzle to puzzle from the snapshot vocabulary', async () => {
    const plan = planQuery('puzle', {}, await vocabulary.getCorrector());
    expect(plan.correction?.corrected).toBe('puzzle');
    expect(plan.correction!.confidence).toBeGreaterThanOrEqual(HIGH_CONFIDENCE);
  });

  it('strips the filler from remote wali gadi and leaves the words that carry meaning', async () => {
    const plan = planQuery('remote wali gadi', {}, await vocabulary.getCorrector());
    expect(plan.text.split(' ')).toEqual(expect.arrayContaining(['remote', 'gadi']));
    expect(plan.text).not.toMatch(/wali/);
    expect(plan.correction).toBeNull();
  });

  it('leaves gudiya alone (a curated word is never "corrected")', async () => {
    const plan = planQuery('gudiya', {}, await vocabulary.getCorrector());
    expect(plan.text).toBe('gudiya');
    expect(plan.correction).toBeNull();
  });

  it('offers kitchen for kichen', async () => {
    const plan = planQuery('kichen', {}, await vocabulary.getCorrector());
    expect(plan.correction?.corrected).toBe('kitchen');
  });

  // The failures the owner measured on 25 Nov 2026. Each becomes a real
  // assertion in the step that fixes it.
  it.todo('A3a: tedy ber is corrected to teddy bear');
  it.todo('A5a: ladko ke liye bandook drops the unknown word, not the product');
  it.todo('A4: bday return gift is read as an occasion with a price cap');
  it.todo('A4: gift for 5 saal ki ladki is understood without a relaxed match');
});
