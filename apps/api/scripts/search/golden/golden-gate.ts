/**
 * The gate: compares a run with the saved baseline and decides whether a
 * search change may land. Pure functions (tested in `test/search-golden.spec.ts`).
 *
 * A change is blocked when
 *   - a query that passed now fails (regression),
 *   - anything on the "working well" list fails,
 *   - the query set and the baseline are out of step (a query added, removed
 *     or renamed without re-saving the baseline), or
 *   - a headline metric got worse: zero-result rate, success@5, MRR,
 *     auto-correction precision or honest answers.
 */
import type { Metrics, QueryResult } from './golden-score';

export interface BaselineFile {
  savedAt: string;
  commit: string;
  /** Hash of the catalogue the results were measured on. */
  snapshotSha256: string;
  engine: string;
  metrics: Metrics;
  results: Array<Pick<QueryResult, 'id' | 'q' | 'pass' | 'reason' | 'total' | 'firstRelevantRank' | 'correction' | 'relaxed' | 'top5'>>;
}

export interface Diff {
  regressions: Array<{ id: string; q: string; reason: string }>;
  fixes: Array<{ id: string; q: string }>;
  /** Still passing, but the first relevant product moved down (reported; gated through MRR). */
  rankDrops: Array<{ id: string; q: string; from: number; to: number | null }>;
  /** Still passing, but the number of results fell by more than half (reported only). */
  totalDrops: Array<{ id: string; q: string; from: number; to: number }>;
  added: string[];
  removed: string[];
  pinnedFailures: Array<{ id: string; q: string; reason: string }>;
  /** Headline metrics that got worse, as readable lines. */
  metricRegressions: string[];
}

/** Ranking ties can reorder between runs; anything past this is a real drop. */
export const MRR_TOLERANCE = 0.005;

function worse(name: string, before: number | null, now: number | null, higherIsBetter: boolean, tolerance = 0): string | null {
  if (before == null || now == null) return null;
  const delta = higherIsBetter ? before - now : now - before;
  return delta > tolerance ? `${name}: ${before} -> ${now}` : null;
}

export function metricRegressions(before: Metrics, now: Metrics): string[] {
  return [
    worse('zero-result rate', before.zeroResultRate, now.zeroResultRate, false),
    worse('success@5', before.successAt5, now.successAt5, true),
    worse('MRR', before.mrr, now.mrr, true, MRR_TOLERANCE),
    worse('auto-correction precision', before.autoCorrectionPrecision, now.autoCorrectionPrecision, true),
    worse('honest answers', before.guardPassRate, now.guardPassRate, true),
  ].filter((line): line is string => line !== null);
}

export function diffAgainstBaseline(baseline: BaselineFile, results: QueryResult[], metrics: Metrics): Diff {
  const before = new Map(baseline.results.map((r) => [r.id, r]));
  const now = new Map(results.map((r) => [r.id, r]));
  const diff: Diff = {
    regressions: [],
    fixes: [],
    rankDrops: [],
    totalDrops: [],
    added: [],
    removed: [],
    pinnedFailures: [],
    metricRegressions: metricRegressions(baseline.metrics, metrics),
  };
  for (const r of results) {
    if (r.pinned && !r.pass) diff.pinnedFailures.push({ id: r.id, q: r.q, reason: r.reason });
    const b = before.get(r.id);
    if (!b) {
      diff.added.push(r.id);
      continue;
    }
    if (b.pass && !r.pass) diff.regressions.push({ id: r.id, q: r.q, reason: r.reason });
    else if (!b.pass && r.pass) diff.fixes.push({ id: r.id, q: r.q });
    else if (b.pass && r.pass) {
      if (b.firstRelevantRank != null && (r.firstRelevantRank == null || r.firstRelevantRank > b.firstRelevantRank)) {
        diff.rankDrops.push({ id: r.id, q: r.q, from: b.firstRelevantRank, to: r.firstRelevantRank });
      }
      if (b.total >= 4 && r.total * 2 < b.total) diff.totalDrops.push({ id: r.id, q: r.q, from: b.total, to: r.total });
    }
  }
  for (const id of before.keys()) if (!now.has(id)) diff.removed.push(id);
  return diff;
}

/** Why the gate fails, as readable lines; empty when the change may land. */
export function gateFailures(diff: Diff): string[] {
  const out: string[] = [];
  if (diff.regressions.length) out.push(`${diff.regressions.length} query(ies) that passed now fail`);
  if (diff.pinnedFailures.length) out.push(`${diff.pinnedFailures.length} working-list query(ies) fail`);
  if (diff.removed.length) out.push(`removed or renamed without re-saving the baseline: ${diff.removed.join(', ')}`);
  if (diff.added.length) out.push(`added without re-saving the baseline: ${diff.added.join(', ')}`);
  for (const line of diff.metricRegressions) out.push(`metric got worse: ${line}`);
  return out;
}

export const gateFails = (diff: Diff) => gateFailures(diff).length > 0;

/**
 * What blocks REPLACING a baseline with this run. Adding and removing queries
 * is what a re-save is for; losing a passing query or a metric is not, unless
 * the person saving says so explicitly.
 */
export function saveBlockers(diff: Diff): string[] {
  const out: string[] = [];
  for (const r of diff.regressions) out.push(`regression: ${r.q} [${r.id}] ${r.reason}`);
  for (const line of diff.metricRegressions) out.push(`metric got worse: ${line}`);
  return out;
}
