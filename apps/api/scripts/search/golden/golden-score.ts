/**
 * Scoring for the golden search set. Pure functions: no engine, no I/O, so
 * the rules themselves are unit-tested (`test/search-golden.spec.ts`).
 *
 * One expectation type per query:
 *   mustContainTerm    a top-5 product name contains one of `terms`
 *   mustReturnCategory a top-5 product is in one of `categories` (category or subcategory slug;
 *                      `*` = any toy, for gift / age / budget queries with no product noun)
 *   mustCorrectTo      the engine corrects (or offers) `corrected`; with `terms`/`categories`
 *                      the corrected results must also be relevant
 *   zeroWithRelated    not stocked: the shopper gets a related suggestion, never a silent miss
 *   mustNotContain     none of the top-10 product names contains one of `terms`
 *   honestZero         nothing is shown and nothing is "corrected" into something else
 */
export type Expectation =
  | { type: 'mustContainTerm'; terms: string[] }
  | { type: 'mustReturnCategory'; categories: string[] }
  | { type: 'mustCorrectTo'; corrected: string; terms?: string[]; categories?: string[] }
  | { type: 'zeroWithRelated' }
  | { type: 'mustNotContain'; terms: string[] }
  | { type: 'honestZero' };

export const EXPECTATION_TYPES = [
  'mustContainTerm',
  'mustReturnCategory',
  'mustCorrectTo',
  'zeroWithRelated',
  'mustNotContain',
  'honestZero',
] as const;

export const GROUPS = [
  'working',
  'english-typo',
  'hinglish',
  'hindi-script',
  'intent',
  'brand-not-carried',
  'identifier',
  'honest-zero',
  'persona',
  'catalogue',
] as const;

export interface GoldenQuery {
  id: string;
  q: string;
  group: (typeof GROUPS)[number];
  expect: Expectation;
  /** Relevant products must cost at most this (rupees). */
  maxPrice?: number;
  /** Relevant products must suit a child of this age range, in months. */
  ageMonths?: [number, number];
  /** An automatic correction is a failure (identifiers, brands, junk). */
  noCorrection?: boolean;
  /** A relaxed ("partial match") answer is a failure: every word should be understood. */
  clean?: boolean;
  /**
   * A broad request ("gift under 500") should bring a real range, not just
   * the handful of products with the literal word in their name.
   */
  minTotal?: number;
  /** On the "working well" list: may never fail, baseline or not. */
  pinned?: boolean;
  /** `autocomplete` scores the dropdown (categories + products) instead of the results page. */
  surface?: 'search' | 'autocomplete';
  /** The plan step expected to make a currently failing query pass. */
  step?: string;
  /** Where the query came from. */
  source: string;
  note?: string;
}

export interface ScoredProduct {
  id: string;
  name: string;
  price: number;
  ageMin: number | null;
  ageMax: number | null;
  categorySlug: string | null;
  subcategorySlug: string | null;
}

/** What the engine answered, reduced to what scoring needs. */
export interface Observation {
  total: number;
  /** In ranked order. For autocomplete: suggested categories first, then products. */
  products: ScoredProduct[];
  /** Autocomplete only: suggested category names, in order. */
  categoryNames?: string[];
  correction: { mode: 'auto' | 'suggest'; corrected: string } | null;
  relaxed: boolean;
  related: string[];
  engine: string;
  degraded: boolean;
  ms: number;
}

export interface QueryResult {
  id: string;
  q: string;
  group: string;
  type: Expectation['type'];
  pinned: boolean;
  pass: boolean;
  /** Why it failed, in a few words; '' when it passed. */
  reason: string;
  total: number;
  /** A relevant product (or, in the dropdown, a relevant category) is in the first five. */
  hit5: boolean;
  /** 1-based rank of the first relevant product in the returned window; null if none. */
  firstRelevantRank: number | null;
  correction: string | null;
  relaxed: boolean;
  related: string[];
  top5: string[];
  engine: string;
  ms: number;
}

const POSITIVE = new Set<Expectation['type']>(['mustContainTerm', 'mustReturnCategory', 'mustCorrectTo']);
export const isPositive = (type: Expectation['type']) => POSITIVE.has(type);

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * A term is a plain word or phrase matched on word boundaries with an
 * optional plural ("car" matches "Cars", not "Cartoon"); prefix it with
 * `re:` to give a regular expression instead.
 */
export function termMatcher(term: string): RegExp {
  if (term.startsWith('re:')) return new RegExp(term.slice(3), 'iu');
  const words = term.trim().split(/\s+/).map(escapeRegex).join('[\\s-]+');
  return new RegExp(`(?<![\\p{L}\\p{N}])${words}(?:s|es)?(?![\\p{L}\\p{N}])`, 'iu');
}

function matchesAny(text: string, terms: string[] | undefined): boolean {
  return !!terms?.some((t) => termMatcher(t).test(text));
}

function suitsAge(p: ScoredProduct, range: [number, number]): boolean {
  // Unknown age range = not excluded; the storefront treats it the same way.
  const min = p.ageMin ?? 0;
  const max = p.ageMax ?? 999;
  return min <= range[1] && max >= range[0];
}

export function isRelevant(query: GoldenQuery, p: ScoredProduct): boolean {
  const e = query.expect;
  let hit = false;
  if (e.type === 'mustContainTerm') hit = matchesAny(p.name, e.terms);
  else if (e.type === 'mustReturnCategory') hit = inCategory(p, e.categories);
  else if (e.type === 'mustCorrectTo') {
    hit = e.terms || e.categories ? matchesAny(p.name, e.terms) || inCategory(p, e.categories) : true;
  }
  if (!hit) return false;
  if (query.maxPrice != null && p.price > query.maxPrice) return false;
  if (query.ageMonths && !suitsAge(p, query.ageMonths)) return false;
  return true;
}

/** `*` = any category: the query asks for "a toy" (gift, age or budget intent with no product noun). */
function inCategory(p: ScoredProduct, slugs: string[] | undefined): boolean {
  if (!slugs?.length) return false;
  if (slugs.includes('*')) return true;
  return (!!p.categorySlug && slugs.includes(p.categorySlug)) || (!!p.subcategorySlug && slugs.includes(p.subcategorySlug));
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

export function scoreQuery(query: GoldenQuery, o: Observation): QueryResult {
  const e = query.expect;
  const top5 = o.products.slice(0, 5);
  const firstIdx = o.products.findIndex((p) => isRelevant(query, p));
  const firstRelevantRank = isPositive(e.type) && firstIdx >= 0 ? firstIdx + 1 : null;
  const autoCorrected = o.correction?.mode === 'auto';
  let reason = '';
  let hit5 = false;

  if (o.degraded) reason = 'answered by the fallback engine';
  else if (e.type === 'honestZero') {
    if (o.total > 0 || o.products.length > 0) reason = `showed ${o.total} results`;
    else if (autoCorrected) reason = `auto-corrected to "${o.correction!.corrected}"`;
  } else if (e.type === 'zeroWithRelated') {
    if (!o.related.length) reason = o.total === 0 ? 'dead end: no related suggestion' : 'no related suggestion (results shown as if stocked)';
    else if (autoCorrected) reason = `auto-corrected to "${o.correction!.corrected}"`;
  } else if (e.type === 'mustNotContain') {
    const bad = o.products.slice(0, 10).find((p) => matchesAny(p.name, e.terms));
    if (bad) reason = `showed "${bad.name.slice(0, 60)}"`;
  } else {
    const categoryHit = query.surface === 'autocomplete' && matchesAny((o.categoryNames ?? []).join(' | '), termsOf(e));
    hit5 = top5.some((p) => isRelevant(query, p)) || categoryHit;
    if (e.type === 'mustCorrectTo') {
      const got = o.correction ? norm(o.correction.corrected) : '';
      if (!got.includes(norm(e.corrected))) reason = got ? `corrected to "${got}", expected "${e.corrected}"` : 'no correction offered';
      else if ((e.terms || e.categories) && !hit5) reason = 'correction offered but results not relevant';
    } else if (!hit5) {
      reason = o.total === 0 ? 'zero results' : 'nothing relevant in the top 5';
    }
    // A price or age the shopper stated is a promise about everything shown
    // first, not about one lucky product among five.
    if (!reason && query.surface !== 'autocomplete') reason = constraintViolation(query, top5);
    if (!reason && query.clean && o.relaxed) reason = 'only a partial (relaxed) match';
    if (!reason && query.minTotal != null && o.total < query.minTotal) {
      reason = `only ${o.total} results for a broad request (expected at least ${query.minTotal})`;
    }
  }
  if (!reason && query.noCorrection && autoCorrected) reason = `auto-corrected to "${o.correction!.corrected}"`;

  return {
    id: query.id,
    q: query.q,
    group: query.group,
    type: e.type,
    pinned: query.pinned === true,
    pass: reason === '',
    reason,
    total: o.total,
    hit5,
    firstRelevantRank,
    correction: o.correction ? `${o.correction.mode}:${o.correction.corrected}` : null,
    relaxed: o.relaxed,
    related: o.related,
    top5: top5.map((p) => p.name),
    engine: o.engine,
    ms: o.ms,
  };
}

function termsOf(e: Expectation): string[] | undefined {
  return 'terms' in e ? e.terms : undefined;
}

/** The first top-5 product that breaks the price or age the query stated; '' if none. */
function constraintViolation(query: GoldenQuery, top5: ScoredProduct[]): string {
  for (const p of top5) {
    if (query.maxPrice != null && p.price > query.maxPrice) {
      return `showed "${p.name.slice(0, 50)}" at Rs ${p.price}, over the Rs ${query.maxPrice} asked for`;
    }
    if (query.ageMonths && !suitsAge(p, query.ageMonths)) {
      return `showed "${p.name.slice(0, 50)}" (rated ${p.ageMin}-${p.ageMax} months) for a child of ${query.ageMonths[0]}-${query.ageMonths[1]} months`;
    }
  }
  return '';
}

export interface Metrics {
  queries: number;
  passed: number;
  passRate: number;
  /** Queries that should return products. */
  positives: number;
  zeroResultRate: number | null;
  /** Share of those with a relevant product in the first five. */
  successAt5: number | null;
  /** Share of those meeting their whole expectation (correction, price, age, clean match, range). */
  positivePassRate: number | null;
  /** Mean reciprocal rank of the first relevant product, over the first 24 results. */
  mrr: number | null;
  /** Not-stocked, junk and must-not-show queries answered honestly. */
  guards: number;
  guardPassRate: number | null;
  autoCorrections: number;
  autoCorrectionPrecision: number | null;
  pinnedFailures: number;
}

const ratio = (n: number, d: number) => (d ? Math.round((n / d) * 1000) / 1000 : null);

/**
 * Was an applied automatic correction the right call for this query?
 *
 * Right = it took the shopper to what they were looking for (a relevant
 * product in the first five). Whether it is the exact spelling we expect is
 * a separate, stricter question that `pass` answers for `mustCorrectTo`:
 * "tedy ber" shown as "teddy ber" with teddy bears on screen is a correct
 * correction that has not finished the job yet.
 * Wrong = it was applied where none may be (identifiers, brands, junk, a
 * thing the shop does not stock), or it led somewhere irrelevant.
 */
function autoCorrectionRight(query: GoldenQuery, r: QueryResult): boolean {
  const e = query.expect;
  if (query.noCorrection || e.type === 'honestZero' || e.type === 'zeroWithRelated') return false;
  if (e.type === 'mustCorrectTo' && norm(r.correction ?? '').includes(norm(e.corrected))) return true;
  return isPositive(e.type) ? r.hit5 : r.pass;
}

export function summarize(queries: GoldenQuery[], results: QueryResult[]): Metrics {
  const byId = new Map(queries.map((q) => [q.id, q]));
  const positives = results.filter((r) => isPositive(r.type));
  // The dropdown has no ranked product window worth an MRR; score it on success only.
  const ranked = positives.filter((r) => byId.get(r.id)?.surface !== 'autocomplete');
  const guards = results.filter((r) => !isPositive(r.type));
  const auto = results.filter((r) => r.correction?.startsWith('auto:'));
  const autoRight = auto.filter((r) => autoCorrectionRight(byId.get(r.id)!, r));
  const mrrSum = ranked.reduce((sum, r) => sum + (r.firstRelevantRank ? 1 / r.firstRelevantRank : 0), 0);
  const passed = results.filter((r) => r.pass).length;
  return {
    queries: results.length,
    passed,
    passRate: ratio(passed, results.length) ?? 0,
    positives: positives.length,
    zeroResultRate: ratio(positives.filter((r) => r.total === 0).length, positives.length),
    successAt5: ratio(positives.filter((r) => r.hit5).length, positives.length),
    positivePassRate: ratio(positives.filter((r) => r.pass).length, positives.length),
    mrr: ranked.length ? Math.round((mrrSum / ranked.length) * 1000) / 1000 : null,
    guards: guards.length,
    guardPassRate: ratio(guards.filter((r) => r.pass).length, guards.length),
    autoCorrections: auto.length,
    autoCorrectionPrecision: ratio(autoRight.length, auto.length),
    pinnedFailures: results.filter((r) => r.pinned && !r.pass).length,
  };
}

export function summarizeByGroup(queries: GoldenQuery[], results: QueryResult[]): Record<string, Metrics> {
  const groups = [...new Set(results.map((r) => r.group))];
  return Object.fromEntries(
    groups.map((g) => {
      const rs = results.filter((r) => r.group === g);
      const ids = new Set(rs.map((r) => r.id));
      return [g, summarize(queries.filter((q) => ids.has(q.id)), rs)];
    }),
  );
}
