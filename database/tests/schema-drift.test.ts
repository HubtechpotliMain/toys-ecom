import { describe, expect, it } from 'vitest';
import postgres from 'postgres';
import { getTableConfig, type PgTable } from 'drizzle-orm/pg-core';
import * as schema from '../src/schema';

const testUrl = process.env.TEST_DATABASE_URL;

/**
 * Tables whose models exist but whose CREATE has never run in production —
 * unshipped analytics / security / quality / ops modules. Recorded here so this
 * suite gates *new* drift instead of being permanently red. Deleting a name from
 * this list is how you assert that module has been migrated.
 */
const UNMIGRATED_TABLES = new Set([
    'analytics_event_idempotency',
    'analytics_alert_channels',
    'analytics_metric_definitions',
    'analytics_dashboard_definitions',
    'analytics_kpi_daily',
    'analytics_report_definitions',
    'analytics_saved_reports',
    'analytics_scheduled_reports',
    'analytics_export_jobs',
    'analytics_forecasts',
    'analytics_insights',
    'analytics_alert_rules',
    'analytics_alert_events',
    'analytics_aggregation_runs',
    'slug_history',
    'seo_audit_log',
    'seo_scores',
    'seo_keywords',
    'seo_internal_links',
    'marketing_segment_members',
    'whatsapp_queue',
    'security_events',
    'security_fraud_signals',
    'security_threat_alerts',
    'security_consent_records',
    'security_data_requests',
    'security_policies',
    'security_ip_reputation',
    'oauth_identities',
    'magic_link_tokens',
    'abac_policies',
    'security_alert_channels',
    'security_secrets_meta',
    'security_pen_test_items',
    'quality_test_suites',
    'quality_test_runs',
    'quality_coverage_snapshots',
    'quality_gate_results',
    'quality_defects',
    'quality_budgets',
    'quality_contracts',
    'ops_environments',
    'ops_deployments',
    'ops_backup_jobs',
    'ops_incidents',
    'ops_alerts',
    'ops_health_snapshots',
]);


/**
 * Every column the Drizzle models declare must exist in the database.
 *
 * This is not a style check. Drizzle lists *every* mapped column in an INSERT —
 * defaulted ones as `default` — so a column that exists in the model but not in
 * the database turns every insert into that table into a hard Postgres error.
 * That is exactly how CMS page publishing broke: `cms_publish_events` was
 * created without `updated_at` while the model declared `...timestamps`, so the
 * publish transaction's audit insert failed and rolled back the whole publish,
 * surfacing as an opaque HTTP 500 (fixed by 0089_cms_publish_events_updated_at).
 */
describe.skipIf(!testUrl)('schema drift: models vs database', () => {
  it('has no model column missing from the database', async () => {
    const sql = postgres(testUrl!, { max: 1, prepare: false });
    try {
      const rows = await sql<{ table_name: string; column_name: string }[]>`
        select table_name, column_name
        from information_schema.columns
        where table_schema = 'public'
      `;
      const live = new Map<string, Set<string>>();
      for (const r of rows) {
        if (!live.has(r.table_name)) live.set(r.table_name, new Set());
        live.get(r.table_name)!.add(r.column_name);
      }

      const drift: string[] = [];
      for (const value of Object.values(schema)) {
        let config: ReturnType<typeof getTableConfig>;
        try {
          config = getTableConfig(value as PgTable);
        } catch {
          continue; // not a table (enum, relation, helper, type)
        }
        const liveCols = live.get(config.name);
        if (!liveCols) continue; // missing tables are asserted separately below
        const missing = config.columns.map((c) => c.name).filter((c) => !liveCols.has(c));
        if (missing.length) drift.push(`${config.name}: ${missing.join(', ')}`);
      }

      expect(drift, `columns declared in the Drizzle models but absent from the database:\n${drift.join('\n')}`).toEqual([]);
    } finally {
      await sql.end();
    }
  });

  it('has no unexpected model table missing from the database', async () => {
    const sql = postgres(testUrl!, { max: 1, prepare: false });
    try {
      const rows = await sql<{ table_name: string }[]>`
        select table_name from information_schema.tables where table_schema = 'public'
      `;
      const live = new Set(rows.map((r) => r.table_name));
      const missing: string[] = [];
      for (const value of Object.values(schema)) {
        try {
          const config = getTableConfig(value as PgTable);
          if (!live.has(config.name) && !UNMIGRATED_TABLES.has(config.name)) missing.push(config.name);
        } catch {
          continue;
        }
      }
      expect(missing, `tables declared in the Drizzle models but absent from the database:\n${missing.join('\n')}`).toEqual([]);
    } finally {
      await sql.end();
    }
  });
});

describe('schema drift guard', () => {
  it('cms_publish_events declares the timestamps pair that 0089 backfilled', () => {
    const config = getTableConfig(schema.cmsPublishEvents);
    const names = config.columns.map((c) => c.name);
    expect(names).toContain('created_at');
    expect(names).toContain('updated_at');
  });
});

/**
 * Drizzle decides what to run by timestamp, not by hash: PgDialect.migrate reads
 * the single newest `created_at` from drizzle.__drizzle_migrations and runs only
 * migrations whose journal `when` is strictly greater. A journal entry added with
 * a `when` below that watermark is silently skipped — no error, no log.
 *
 * That is how production drifted. `0079_checkout_shipping_policy` carries
 * when=1789194600000 while 0080–0088 sit ~16s lower, so once 0079 was applied
 * every later migration was skipped and had to be applied by hand. Guard the
 * invariant that makes the sequence replayable: `when` must increase with `idx`.
 */
describe('migration journal ordering', () => {
  it('has strictly increasing `when` in idx order', async () => {
    const journal = (await import('../drizzle/meta/_journal.json')).default as {
      entries: { idx: number; tag: string; when: number }[];
    };
    const ordered = [...journal.entries].sort((a, b) => a.idx - b.idx);
    const regressions: string[] = [];
    for (let i = 1; i < ordered.length; i += 1) {
      if (ordered[i].when <= ordered[i - 1].when) {
        regressions.push(
          `${ordered[i].tag} (when=${ordered[i].when}) is not after ${ordered[i - 1].tag} (when=${ordered[i - 1].when})`,
        );
      }
    }
    // The two historical regressions that caused the production drift:
    //   0030_customer_ai carries a `when` a year ahead of 0031_seo_engine, which
    //     is why 0031-0049 (analytics / security / quality / ops platforms) never
    //     ran and 47 of their tables are still absent from production.
    //   0079_checkout_shipping_policy sits ~62s above 0080, skipping 0080-0088.
    // Both ranges were applied by hand. Raising their `when` now would make
    // migrate() replay them, so they are recorded here rather than 'fixed'.
    const KNOWN = new Set(['0031_seo_engine', '0080_illegal_madame_masque']);
    const unexpected = regressions.filter((r) => !KNOWN.has(r.split(' ')[0]));
    expect(unexpected, `journal entries that migrate() would silently skip:\n${unexpected.join('\n')}`).toEqual([]);
  });

  it('places the newest migration above every earlier `when`', async () => {
    const journal = (await import('../drizzle/meta/_journal.json')).default as {
      entries: { idx: number; tag: string; when: number }[];
    };
    const ordered = [...journal.entries].sort((a, b) => a.idx - b.idx);
    const newest = ordered[ordered.length - 1];
    const maxEarlier = Math.max(...ordered.slice(0, -1).map((e) => e.when));
    expect(
      newest.when,
      `${newest.tag} must have a \`when\` greater than every earlier entry (${maxEarlier}) or migrate() will skip it`,
    ).toBeGreaterThan(maxEarlier);
  });
});
