/**
 * Search quality on the admin report: "clicked in the first five" and
 * "searched again within 60 seconds".
 *
 * Two layers:
 *  1. The report's arithmetic, with the repository mocked (always runs).
 *  2. The SQL itself, against a real Postgres engine (PGlite, in memory).
 *     Opt-in, exactly like alt-gallery-apply.integration.spec.ts: PGlite is
 *     not a dependency of this repo, so point PGLITE_MODULE at an installed
 *     copy's entry file to run it; without it this layer is skipped.
 */
import { pathToFileURL } from 'node:url';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { drizzle } from 'drizzle-orm/pg-proxy';
import { SearchAnalyticsService } from '../src/modules/search/engines/search-analytics.service';
import { SearchRepository } from '../src/modules/search/search.repository';

function reportWith(quality: unknown) {
  const repo = {
    getSearchTotals: vi.fn(async () => [{ searches: 200, clicks: 50, zeroResults: 20, uniqueQueries: 90 }]),
    getTopSearches: vi.fn(async () => []),
    getZeroResultSearches: vi.fn(async () => []),
    getLatencyStats: vi.fn(async () => []),
    getFunnelByQuery: vi.fn(async () => ({ rows: [] })),
    listRecentLogs: vi.fn(async () => []),
    getSearchQuality: typeof quality === 'function' ? (quality as () => Promise<unknown>) : vi.fn(async () => quality),
  };
  return new SearchAnalyticsService(repo as never, { emit: vi.fn() } as never).getDashboard(30);
}

describe('search report: quality rates', () => {
  it('divides top-five clicks by searches that had results, and reformulations by all searches seen', async () => {
    const { summary } = await reportWith({ rows: [{ viewed: 80, with_results: 64, clicked_top_five: 16, reformulated: 12 }] });
    expect(summary.trackedSearches).toBe(80);
    expect(summary.topFiveClickRate).toBe(25);
    expect(summary.reformulationRate).toBe(15);
  });

  it('accepts the rows as a plain array too (the driver in production returns one)', async () => {
    const { summary } = await reportWith([{ viewed: 10, with_results: 10, clicked_top_five: 3, reformulated: 1 }]);
    expect(summary.topFiveClickRate).toBe(30);
    expect(summary.reformulationRate).toBe(10);
  });

  it('says "unknown" (null), never 0%, when nothing has been seen yet', async () => {
    const { summary } = await reportWith({ rows: [{ viewed: 0, with_results: 0, clicked_top_five: 0, reformulated: 0 }] });
    expect(summary.trackedSearches).toBe(0);
    expect(summary.topFiveClickRate).toBeNull();
    expect(summary.reformulationRate).toBeNull();
  });

  it('still loads the rest of the report when the quality query fails', async () => {
    const { summary } = await reportWith(async () => {
      throw new Error('relation "event_tracking" does not exist');
    });
    expect(summary.totalSearches).toBe(200);
    expect(summary.zeroResultRate).toBe(10);
    expect(summary.topFiveClickRate).toBeNull();
    expect(summary.reformulationRate).toBeNull();
  });
});

const MODULE = process.env.PGLITE_MODULE;

const DDL = `
CREATE TABLE search_logs (id uuid PRIMARY KEY, query varchar(255) NOT NULL, user_id uuid, session_id varchar(100),
  result_count int NOT NULL DEFAULT 0, latency_ms int, filters jsonb DEFAULT '{}', source varchar(30) NOT NULL DEFAULT 'web',
  created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE event_tracking (id uuid NOT NULL DEFAULT gen_random_uuid(), event_name varchar(100) NOT NULL, user_id uuid,
  session_id varchar(100), anonymous_id varchar(100), metadata jsonb DEFAULT '{}', occurred_at timestamptz NOT NULL DEFAULT now());
`;

const sid = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;

describe.skipIf(!MODULE)('search quality SQL (PGlite)', () => {
  let repo: SearchRepository;
  let exec: (sql: string) => Promise<unknown>;

  const quality = async (days = 30) => {
    const res = (await repo.getSearchQuality(days)) as unknown;
    const rows = Array.isArray(res) ? res : (res as { rows: unknown[] }).rows;
    return rows[0] as { viewed: number; with_results: number; clicked_top_five: number; reformulated: number };
  };

  beforeAll(async () => {
    const { PGlite } = (await import(pathToFileURL(MODULE!).href)) as {
      PGlite: new () => { exec(sql: string): Promise<unknown>; query(sql: string, params: unknown[], opts?: { rowMode?: 'array' | 'object' }): Promise<{ rows: unknown[] }> };
    };
    const client = new PGlite();
    exec = (s) => client.exec(s);
    await client.exec(DDL);
    const db = drizzle(async (text, params, method) => {
      const r = await client.query(text, params as unknown[], { rowMode: method === 'all' ? 'array' : 'object' });
      return { rows: r.rows as never };
    });
    repo = new SearchRepository({ db } as never);

    const log = (n: number, query: string, results: number) => `('${sid(n)}', '${query}', ${results})`;
    const view = (visit: string | null, n: number | string, secondsAgo: number) =>
      `('search.viewed', ${visit ? `'${visit}'` : 'NULL'}, '{"surface":"search","searchId":"${typeof n === 'number' ? sid(n) : n}","total":5}', now() - interval '${secondsAgo} seconds')`;
    const click = (visit: string, n: number, position: string | number, secondsAgo: number, surface = 'search') =>
      `('list.click', '${visit}', '{"surface":"${surface}","searchId":"${sid(n)}","productId":"p","position":${JSON.stringify(position)}}', now() - interval '${secondsAgo} seconds')`;

    await client.exec(`
      INSERT INTO search_logs (id, query, result_count) VALUES
        ${log(1, 'teddy', 10)}, ${log(2, 'rc car', 5)}, ${log(3, 'RC Cars', 20)},
        ${log(4, 'lego', 0)}, ${log(5, 'blocks', 8)},
        ${log(6, 'doll', 3)}, ${log(7, 'Doll', 3)}, ${log(8, 'barbie', 4)},
        ${log(9, 'old search', 4)};
      INSERT INTO event_tracking (event_name, session_id, metadata, occurred_at) VALUES
        -- Visit A: "teddy" (clicked at position 3), then "rc car" 30 s later (no click), then "rc cars" 20 s after that (clicked at 9).
        ${view('visit-a', 1, 1000)}, ${click('visit-a', 1, 3, 990)},
        ${view('visit-a', 2, 970)},
        ${view('visit-a', 3, 950)}, ${click('visit-a', 3, 9, 940)},
        -- The shopper came Back to "teddy" later: the same search, counted once.
        ${view('visit-a', 1, 900)},
        -- Visit B: a zero-result search, then different words 40 s later.
        ${view('visit-b', 4, 500)}, ${view('visit-b', 5, 460)},
        -- Visit C: the same words again 10 s later (a filter change), then different words two minutes on.
        ${view('visit-c', 6, 400)}, ${view('visit-c', 7, 390)}, ${view('visit-c', 8, 270)},
        -- Not counted: no visit id; a search id that was never logged; a click from a listing page; a position that is not a number.
        ${view(null, 2, 300)},
        ${view('visit-d', '99999999-0000-4000-8000-000000000000', 300)},
        ${click('visit-c', 6, 1, 395, 'plp')},
        ${click('visit-b', 5, 'first', 450)};
    `);
  });

  it('counts each search once per visit, clicks in the first five, and searches repeated with other words within 60 s', async () => {
    const q = await quality();
    // Searches 1-8, once each.
    expect(q.viewed).toBe(8);
    // "lego" had none.
    expect(q.with_results).toBe(7);
    // Only "teddy": position 3. "rc cars" was clicked at 9; the listing-page click and the non-numeric position do not count.
    expect(q.clicked_top_five).toBe(1);
    // "rc car" -> "rc cars" (20 s, never clicked) and "lego" -> "blocks" (40 s).
    // Not: "teddy" (clicked), "doll" -> "Doll" (same words), "Doll" -> "barbie" (two minutes).
    // "blocks" has a click whose position is unreadable: it still counts as clicked, and it is last in its visit anyway.
    expect(q.reformulated).toBe(2);
  });

  it('leaves out everything before the period asked for', async () => {
    await exec(`
      INSERT INTO event_tracking (event_name, session_id, metadata, occurred_at) VALUES
        ('search.viewed', 'visit-old', '{"surface":"search","searchId":"${sid(9)}","total":4}', now() - interval '40 days');
    `);
    expect((await quality(30)).viewed).toBe(8);
    expect((await quality(60)).viewed).toBe(9);
  });
});
