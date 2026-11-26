import { describe, expect, it } from 'vitest';
import {
  diffAgainstBaseline,
  gateFailures,
  gateFails,
  metricRegressions,
  MRR_TOLERANCE,
  saveBlockers,
  type BaselineFile,
} from '../scripts/search/golden/golden-gate';
import {
  scoreQuery,
  summarize,
  type GoldenQuery,
  type Metrics,
  type Observation,
  type QueryResult,
  type ScoredProduct,
} from '../scripts/search/golden/golden-score';

const product = (over: Partial<ScoredProduct> = {}): ScoredProduct => ({
  id: 'p1',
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
const query = (id: string, over: Partial<GoldenQuery> = {}): GoldenQuery => ({
  id,
  q: id,
  group: 'catalogue',
  expect: { type: 'mustContainTerm', terms: ['car'] },
  source: 'test',
  ...over,
});
const doll = product({ id: 'd', name: 'Doll' });
const hit = (id: string, over: Partial<GoldenQuery> = {}) => scoreQuery(query(id, over), observed({}));
const miss = (id: string, over: Partial<GoldenQuery> = {}) => scoreQuery(query(id, over), observed({ products: [], total: 0 }));
const atRank = (id: string, rank: number) =>
  scoreQuery(query(id), observed({ products: [...Array.from({ length: rank - 1 }, () => doll), product()] }));

function run(results: QueryResult[]) {
  const queries = results.map((r) => query(r.id, { pinned: r.pinned }));
  return { results, metrics: summarize(queries, results) };
}
function baselineOf(results: QueryResult[]): BaselineFile {
  return { savedAt: '2026-11-26T00:00:00.000Z', commit: 'abc', snapshotSha256: 'x', engine: 'test', metrics: run(results).metrics, results };
}
const compare = (before: QueryResult[], now: QueryResult[]) => diffAgainstBaseline(baselineOf(before), now, run(now).metrics);

describe('golden gate', () => {
  it('passes when nothing changed', () => {
    const same = [hit('a'), hit('b'), miss('c')];
    const diff = compare(same, same);
    expect(gateFailures(diff)).toEqual([]);
    expect(gateFails(diff)).toBe(false);
  });

  it('passes, and reports the fix, when a failing query starts passing', () => {
    const diff = compare([hit('a'), miss('c')], [hit('a'), hit('c')]);
    expect(diff.fixes.map((f) => f.id)).toEqual(['c']);
    expect(gateFails(diff)).toBe(false);
  });

  it('fails when a query that passed now fails, even if another one was fixed', () => {
    const diff = compare([hit('a'), miss('c')], [miss('a'), hit('c')]);
    expect(diff.regressions.map((r) => r.id)).toEqual(['a']);
    expect(diff.fixes.map((f) => f.id)).toEqual(['c']);
    expect(gateFailures(diff).join(' | ')).toMatch(/1 query\(ies\) that passed now fail/);
  });

  it('fails when a working-list query fails, even though it also failed in the baseline', () => {
    const pinned = miss('p', { pinned: true });
    const diff = compare([pinned], [pinned]);
    expect(diff.regressions).toEqual([]);
    expect(gateFailures(diff).join(' | ')).toMatch(/working-list/);
  });

  it('fails when a query was removed or renamed: deleting a regressed query cannot pass', () => {
    const removed = compare([hit('a'), hit('cars')], [hit('a')]);
    expect(removed.removed).toEqual(['cars']);
    expect(gateFailures(removed).join(' | ')).toMatch(/removed or renamed.*cars/);

    const renamed = compare([hit('a'), hit('cars')], [hit('a'), miss('cars-v2')]);
    expect(renamed.removed).toEqual(['cars']);
    expect(renamed.added).toEqual(['cars-v2']);
    expect(gateFails(renamed)).toBe(true);
  });

  it('fails when a query was added without re-saving the baseline', () => {
    const diff = compare([hit('a')], [hit('a'), hit('new')]);
    expect(gateFailures(diff).join(' | ')).toMatch(/added without re-saving.*new/);
  });

  it('fails on a ranking collapse that no single query fails on', () => {
    const before = [atRank('a', 1), atRank('b', 1), atRank('c', 1)];
    const now = [atRank('a', 5), atRank('b', 5), atRank('c', 5)];
    const diff = compare(before, now);
    expect(diff.regressions).toEqual([]);
    expect(diff.rankDrops.map((r) => [r.id, r.from, r.to])).toEqual([['a', 1, 5], ['b', 1, 5], ['c', 1, 5]]);
    expect(gateFailures(diff).join(' | ')).toMatch(/metric got worse: MRR: 1 -> 0.2/);
  });

  it('reports a collapse in the number of results without failing on it alone', () => {
    const before = [scoreQuery(query('a'), observed({ total: 302 }))];
    const now = [scoreQuery(query('a'), observed({ total: 5 }))];
    const diff = compare(before, now);
    expect(diff.totalDrops).toEqual([{ id: 'a', q: 'a', from: 302, to: 5 }]);
    expect(gateFails(diff)).toBe(false);
  });

  it('judges each headline metric in its own direction, with a tolerance only on MRR', () => {
    const base: Metrics = {
      queries: 10, passed: 5, passRate: 0.5, positives: 8, zeroResultRate: 0.3, successAt5: 0.6, positivePassRate: 0.5,
      mrr: 0.67, guards: 2, guardPassRate: 0.5, autoCorrections: 4, autoCorrectionPrecision: 0.75, pinnedFailures: 0,
    };
    expect(metricRegressions(base, base)).toEqual([]);
    expect(metricRegressions(base, { ...base, zeroResultRate: 0.1, successAt5: 0.9, mrr: 0.9 })).toEqual([]);
    expect(metricRegressions(base, { ...base, zeroResultRate: 0.31 })).toEqual(['zero-result rate: 0.3 -> 0.31']);
    expect(metricRegressions(base, { ...base, successAt5: 0.59 })).toEqual(['success@5: 0.6 -> 0.59']);
    expect(metricRegressions(base, { ...base, autoCorrectionPrecision: 0.5 })).toEqual(['auto-correction precision: 0.75 -> 0.5']);
    expect(metricRegressions(base, { ...base, guardPassRate: 0 })).toEqual(['honest answers: 0.5 -> 0']);
    expect(metricRegressions(base, { ...base, mrr: 0.67 - MRR_TOLERANCE + 0.001 })).toEqual([]);
    expect(metricRegressions(base, { ...base, mrr: 0.66 })).toEqual(['MRR: 0.67 -> 0.66']);
    // Nothing to compare (no auto-correction happened this run) is not a regression.
    expect(metricRegressions(base, { ...base, autoCorrectionPrecision: null })).toEqual([]);
  });
});

describe('replacing the baseline', () => {
  it('is free when queries were only added, removed or fixed', () => {
    const diff = compare([hit('a'), hit('old'), miss('c')], [hit('a'), hit('c'), hit('new')]);
    expect(diff.added).toEqual(['new']);
    expect(diff.removed).toEqual(['old']);
    expect(saveBlockers(diff)).toEqual([]);
  });

  it('is blocked when it would hide a regression or a worse metric', () => {
    const regressed = compare([hit('a'), hit('b')], [hit('a'), miss('b')]);
    expect(saveBlockers(regressed).join(' | ')).toMatch(/regression: b \[b\] zero results/);
    const collapsed = compare([atRank('a', 1), atRank('b', 1)], [atRank('a', 5), atRank('b', 5)]);
    expect(saveBlockers(collapsed).join(' | ')).toMatch(/metric got worse: MRR/);
  });
});
