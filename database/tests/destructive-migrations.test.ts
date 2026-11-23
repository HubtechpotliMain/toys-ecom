import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Guards against a repeat of 0081_absurd_speed: drizzle-kit generated it from
 * a snapshot that had lost almost every table, so it dropped 292 tables and
 * would have emptied any database migrated from scratch.
 *
 * Every journaled migration is scanned for DROP TABLE / DROP SCHEMA /
 * TRUNCATE. A drop that is intentional must be listed below, by migration
 * tag and table, with the reason.
 */
const ALLOWED_DROPS: Record<string, { tables: string[]; reason: string }> = {
  '0041_analytics_emitters_partition_prompts': {
    tables: ['event_tracking_legacy'],
    reason: 'drops the pre-partition copy after its rows are moved into the partitioned table',
  },
  '0095_storefront_content_corrections': {
    tables: ['kj_0095_brand_slugs'],
    reason: 'scratch table created and dropped inside the same migration',
  },
};

const drizzleDir = join(__dirname, '..', 'drizzle');
const journal = JSON.parse(readFileSync(join(drizzleDir, 'meta', '_journal.json'), 'utf8')) as {
  entries: Array<{ idx: number; tag: string }>;
};

function stripComments(sql: string): string {
  return sql.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' ');
}

function destructiveStatements(sql: string) {
  const found: Array<{ kind: string; target: string }> = [];
  const body = stripComments(sql);
  const dropTable = /\bDROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?([^;]+?)(?:\s+CASCADE|\s+RESTRICT)?\s*;/gi;
  for (const m of body.matchAll(dropTable)) {
    for (const name of m[1]!.split(',')) {
      found.push({ kind: 'DROP TABLE', target: name.trim().replace(/"/g, '').replace(/^public\./, '') });
    }
  }
  for (const m of body.matchAll(/\bDROP\s+SCHEMA\b[^;]*/gi)) found.push({ kind: 'DROP SCHEMA', target: m[0] });
  for (const m of body.matchAll(/\bTRUNCATE\b[^;]*/gi)) found.push({ kind: 'TRUNCATE', target: m[0] });
  return found;
}

describe('journaled migrations', () => {
  it('has a journal to check', () => {
    expect(journal.entries.length).toBeGreaterThan(80);
  });

  for (const entry of journal.entries) {
    it(`${entry.tag} drops nothing that is not allow-listed`, () => {
      const sql = readFileSync(join(drizzleDir, `${entry.tag}.sql`), 'utf8');
      const allowed = new Set(ALLOWED_DROPS[entry.tag]?.tables ?? []);
      const unexpected = destructiveStatements(sql).filter(
        (s) => !(s.kind === 'DROP TABLE' && allowed.has(s.target)),
      );
      expect(unexpected).toEqual([]);
    });
  }

  it('detects the statement shape 0081 used, so the guard is not a no-op', () => {
    expect(destructiveStatements('DROP TABLE "brands" CASCADE;--> statement-breakpoint')).toEqual([
      { kind: 'DROP TABLE', target: 'brands' },
    ]);
    expect(destructiveStatements('-- DROP TABLE "brands";\nSELECT 1;')).toEqual([]);
  });
});
