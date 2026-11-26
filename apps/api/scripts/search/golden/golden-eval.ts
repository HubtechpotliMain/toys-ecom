/**
 * Golden search eval: the gate for every search change.
 *
 *   pnpm --filter @toy-ecom/api search:eval                    run + compare with the saved baseline
 *   pnpm --filter @toy-ecom/api search:eval -- --save-baseline  run + save a new baseline
 *
 * Runs every query in `test/search/golden-queries.json` through the REAL
 * search pipeline (intent, spelling, synonyms, recall cascade, ranking rules)
 * and prints zero-result rate, success@5, MRR, auto-correction precision and
 * a per-query diff against the baseline. Exit code 1 when a query that used
 * to pass now fails, anything on the "working well" list fails, a headline
 * metric got worse, the query set and the baseline are out of step, or no
 * baseline exists (see `golden-gate.ts`).
 *
 * Default source is the committed catalogue snapshot on a local, throwaway
 * Meilisearch: no database, no network, nothing logged anywhere.
 *
 * Options:
 *   --save-baseline        replace the baseline with this run. Refused when it would
 *                          hide a regression or a worse metric (--accept-regressions,
 *                          owner's call) or when the catalogue snapshot changed
 *                          (--new-catalogue).
 *   --no-compare           just print this run (exploratory; not a gate)
 *   --only <text>          only queries whose id or group contains <text> (exploratory; not a gate)
 *   --out <file>           also write the full report as JSON
 *   --source database      faithful run on a READ-ONLY database session and a `kjeval_`
 *                          index on the configured Meilisearch. Touches hosted
 *                          infrastructure: owner go-ahead required. Adds
 *                          --env-file <path>, --reuse-index, --cleanup.
 */
import { execFileSync } from 'node:child_process';
import { setDefaultResultOrder } from 'node:dns';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadSnapshot } from './catalogue-snapshot';
import { createDatabaseHarness, createSnapshotHarness, type EvalHarness } from './eval-harness';
import { diffAgainstBaseline, gateFailures, saveBlockers, type BaselineFile } from './golden-gate';
import { scoreQuery, summarize, summarizeByGroup, type GoldenQuery, type Metrics, type QueryResult } from './golden-score';
import { validateGoldenSet } from './golden-validate';
import { startLocalMeili, type LocalMeili } from './local-meili';

// This laptop's IPv6 route stalls for 20 s before falling back (database mode talks to hosted services).
setDefaultResultOrder('ipv4first');

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const opt = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

const TEST_DIR = resolve(__dirname, '../../../test/search');
const QUERIES_FILE = resolve(TEST_DIR, 'golden-queries.json');

function commitLabel(): string {
  try {
    const run = (...a: string[]) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    const dirty = run('status', '--porcelain', '--untracked-files=no') ? '+uncommitted' : '';
    return `${run('rev-parse', '--short', 'HEAD')}${dirty}`;
  } catch {
    return 'unknown';
  }
}

const pct = (v: number | null) => (v == null ? '   n/a' : `${(v * 100).toFixed(1).padStart(5)}%`);
const fixed = (v: number | null) => (v == null ? '   n/a' : v.toFixed(3).padStart(6));

function percentile(values: number[], p: number): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)]!;
}

function metricsTable(now: Metrics, before: Metrics | null): string {
  const rows: Array<[string, string, string]> = [
    ['queries passing', `${now.passed}/${now.queries}`, before ? `${before.passed}/${before.queries}` : ''],
    ['zero-result rate (lower is better)', pct(now.zeroResultRate), before ? pct(before.zeroResultRate) : ''],
    ['success@5 (relevant toy in first 5)', pct(now.successAt5), before ? pct(before.successAt5) : ''],
    ['full expectation met', pct(now.positivePassRate), before ? pct(before.positivePassRate) : ''],
    ['MRR', fixed(now.mrr), before ? fixed(before.mrr) : ''],
    ['auto-correction precision', `${pct(now.autoCorrectionPrecision)} of ${now.autoCorrections}`, before ? `${pct(before.autoCorrectionPrecision)} of ${before.autoCorrections}` : ''],
    ['honest answers (not stocked / junk)', pct(now.guardPassRate), before ? pct(before.guardPassRate) : ''],
    ['working-list failures', String(now.pinnedFailures), before ? String(before.pinnedFailures) : ''],
  ];
  const head = `  ${'metric'.padEnd(38)}${'this run'.padEnd(18)}${before ? 'baseline' : ''}`;
  return [head, ...rows.map(([name, a, b]) => `  ${name.padEnd(38)}${a.padEnd(18)}${b}`)].join('\n');
}

function baselineJson(file: BaselineFile): string {
  // One result per line: a change to the baseline reads as a per-query diff in review.
  const { results, ...head } = file;
  const lines = results.map((r) => `    ${JSON.stringify(r)}`).join(',\n');
  return `${JSON.stringify(head, null, 2).replace(/\n}$/, '')},\n  "results": [\n${lines}\n  ]\n}\n`;
}

async function main() {
  const source = (opt('--source') ?? 'snapshot') as 'snapshot' | 'database';
  if (source !== 'snapshot' && source !== 'database') throw new Error('--source must be snapshot or database');
  const baselineFile = resolve(TEST_DIR, source === 'snapshot' ? 'golden-baseline.json' : 'golden-baseline.database.json');

  const all = JSON.parse(readFileSync(QUERIES_FILE, 'utf8')) as GoldenQuery[];
  const problems = validateGoldenSet(all);
  if (problems.length) throw new Error(`golden-queries.json is invalid:\n  ${problems.join('\n  ')}`);
  const only = opt('--only');
  const queries = only ? all.filter((q) => q.id.includes(only) || q.group.includes(only)) : all;
  if (!queries.length) throw new Error(`No golden query matches --only ${only}`);

  let meili: LocalMeili | null = null;
  let harness: EvalHarness | null = null;
  try {
    if (source === 'snapshot') {
      meili = await startLocalMeili();
      harness = await createSnapshotHarness(loadSnapshot(), meili);
    } else {
      harness = await createDatabaseHarness({ envFile: opt('--env-file'), reuseIndex: flag('--reuse-index'), cleanup: flag('--cleanup') });
    }
    process.stdout.write(`source: ${harness.label} | ${harness.engine} | ${harness.products} products | ${queries.length} queries\n`);

    const results: QueryResult[] = [];
    for (const query of queries) results.push(scoreQuery(query, await harness.observe(query)));

    const metrics = summarize(queries, results);
    const byGroup = summarizeByGroup(queries, results);
    const engines = [...new Set(results.map((r) => r.engine))];
    const latency = { p50: percentile(results.map((r) => r.ms), 50), p95: percentile(results.map((r) => r.ms), 95) };

    const saving = flag('--save-baseline');
    const exploring = Boolean(only) || flag('--no-compare');
    if (saving && exploring) throw new Error('--save-baseline cannot be combined with --only or --no-compare');
    const baseline = existsSync(baselineFile) ? (JSON.parse(readFileSync(baselineFile, 'utf8')) as BaselineFile) : null;
    const sameCatalogue = baseline !== null && baseline.snapshotSha256 === (harness.snapshotSha256 ?? '');
    const diff = !exploring && baseline && sameCatalogue ? diffAgainstBaseline(baseline, results, metrics) : null;

    process.stdout.write(`\n${metricsTable(metrics, diff ? baseline!.metrics : null)}\n`);
    process.stdout.write(`\n  ${'group'.padEnd(20)}${'pass'.padEnd(10)}${'zero'.padEnd(9)}${'success@5'.padEnd(11)}MRR\n`);
    for (const [group, m] of Object.entries(byGroup)) {
      process.stdout.write(`  ${group.padEnd(20)}${`${m.passed}/${m.queries}`.padEnd(10)}${pct(m.zeroResultRate).padEnd(9)}${pct(m.successAt5).padEnd(11)}${fixed(m.mrr)}\n`);
    }
    process.stdout.write(`\n  engine: ${engines.join(', ')} | local latency p50 ${latency.p50} ms, p95 ${latency.p95} ms (not a production number)\n`);

    const byId = new Map(queries.map((q) => [q.id, q]));
    const failing = results.filter((r) => !r.pass);
    if (failing.length) {
      process.stdout.write(`\n  failing now (${failing.length}):\n`);
      for (const r of failing) {
        const step = byId.get(r.id)?.step;
        process.stdout.write(`    ${r.pinned ? 'PINNED ' : ''}${r.q}  [${r.id}]  ${r.reason}${step ? `  (expected to pass after ${step})` : ''}\n`);
      }
    }

    if (diff) {
      process.stdout.write(`\n  against baseline ${baseline!.commit} (${baseline!.savedAt.slice(0, 10)}):\n`);
      process.stdout.write(`    fixed: ${diff.fixes.length}${diff.fixes.length ? `  ${diff.fixes.map((f) => f.q).join(' | ')}` : ''}\n`);
      process.stdout.write(`    regressions: ${diff.regressions.length}\n`);
      for (const r of diff.regressions) process.stdout.write(`      REGRESSION ${r.q}  [${r.id}]  ${r.reason}\n`);
      for (const r of diff.rankDrops) process.stdout.write(`    rank drop: ${r.q}  first relevant ${r.from} -> ${r.to ?? 'none in window'}\n`);
      for (const r of diff.totalDrops) process.stdout.write(`    fewer results: ${r.q}  ${r.from} -> ${r.to}\n`);
      if (diff.added.length) process.stdout.write(`    not in the baseline: ${diff.added.join(', ')}\n`);
      if (diff.removed.length) process.stdout.write(`    in the baseline but not in the set: ${diff.removed.join(', ')}\n`);
    }

    const report: BaselineFile = {
      savedAt: new Date().toISOString(),
      commit: commitLabel(),
      snapshotSha256: harness.snapshotSha256 ?? '',
      engine: harness.engine,
      metrics,
      results: results.map(({ id, q, pass, reason, total, firstRelevantRank, correction, relaxed, top5 }) => ({
        id,
        q,
        pass,
        reason,
        total,
        firstRelevantRank,
        correction,
        relaxed,
        top5: top5.map((name) => name.slice(0, 70)),
      })),
    };
    const out = opt('--out');
    if (out) writeFileSync(out, JSON.stringify({ ...report, byGroup, latency, results }, null, 1));

    // What stops this run, if anything. An exploratory run (--only,
    // --no-compare) is never a gate and says so.
    const blockers: string[] = [];
    if (exploring) {
      process.stdout.write('\n  exploratory run: not compared with the baseline, not a gate.\n');
    } else if (saving) {
      if (metrics.pinnedFailures > 0) blockers.push('a working-list query fails; a baseline cannot be saved in that state');
      if (baseline && !sameCatalogue && !flag('--new-catalogue')) {
        blockers.push('the catalogue snapshot changed since the saved baseline, so the two cannot be compared; add --new-catalogue to replace it knowingly');
      }
      if (diff && !flag('--accept-regressions')) blockers.push(...saveBlockers(diff));
      if (!blockers.length) {
        writeFileSync(baselineFile, baselineJson(report));
        process.stdout.write(`\n  baseline saved: ${baselineFile}\n`);
      }
    } else if (!baseline) {
      blockers.push('no baseline saved yet; run with --save-baseline on the commit before your change');
    } else if (!diff) {
      blockers.push('the catalogue snapshot differs from the one the baseline was saved on; re-save the baseline before your change (--save-baseline --new-catalogue)');
    } else {
      blockers.push(...gateFailures(diff));
      if (!blockers.length) process.stdout.write('\n  gate passed: nothing regressed and no metric got worse.\n');
    }

    if (blockers.length) {
      process.stdout.write(`\n  ${saving ? 'BASELINE NOT SAVED' : 'GATE FAILED'}:\n${blockers.map((b) => `    - ${b}`).join('\n')}\n`);
      if (saving && diff && saveBlockers(diff).length) process.stdout.write('    (add --accept-regressions only if the owner has accepted them)\n');
      process.exitCode = 1;
    }
  } finally {
    await harness?.close().catch(() => undefined);
    await meili?.stop().catch(() => undefined);
  }
}

main().catch((err) => {
  const first = err instanceof Error ? err.message : String(err);
  console.error(first, String((err as { cause?: unknown })?.cause ?? ''));
  process.exit(1);
});
