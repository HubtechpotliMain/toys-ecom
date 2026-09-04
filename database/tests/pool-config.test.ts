import { describe, expect, it, afterEach, beforeEach } from 'vitest';
import { createDatabase } from '../src/index';

/**
 * The pool's safety settings are invisible until the day they matter, so they
 * are pinned here rather than left to be rediscovered in an incident:
 *
 *  - no statement_timeout meant one unbounded query could hold a slot out of a
 *    pool of ten indefinitely;
 *  - no idle_in_transaction_session_timeout meant a transaction abandoned by a
 *    crashed handler kept its inventory row locks, blocking every later
 *    purchase of the same variant;
 *  - no max_lifetime meant Railway's proxy silently closing long-lived TCP
 *    sessions surfaced as random connection errors;
 *  - `prepare` defaulting to true is fatal behind a transaction-mode pooler,
 *    where each transaction gets a different backend.
 *
 * These assertions read postgres.js's own resolved options, so they fail if a
 * future change drops one. No connection is opened — postgres() is lazy.
 */

const CONN = 'postgresql://user:pass@localhost:5432/testdb';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const opts = (client: unknown) => (client as any).options;

describe('database pool configuration', () => {
  const saved = { ...process.env };

  beforeEach(() => {
    for (const k of [
      'DATABASE_POOL_MAX',
      'DATABASE_STATEMENT_TIMEOUT_MS',
      'DATABASE_IDLE_TX_TIMEOUT_MS',
      'DATABASE_MAX_LIFETIME_SECONDS',
      'DATABASE_PGBOUNCER',
      'SERVICE_NAME',
    ]) {
      delete process.env[k];
    }
  });

  afterEach(() => {
    process.env = { ...saved };
  });

  it('bounds how long a single statement can hold a pool slot', async () => {
    const { client } = createDatabase(CONN);
    expect(opts(client).connection.statement_timeout).toBe(15_000);
    await client.end({ timeout: 0 }).catch(() => undefined);
  });

  it('bounds how long an abandoned transaction can hold its locks', async () => {
    const { client } = createDatabase(CONN);
    expect(opts(client).connection.idle_in_transaction_session_timeout).toBe(10_000);
    await client.end({ timeout: 0 }).catch(() => undefined);
  });

  it('recycles connections before a proxy silently drops them', async () => {
    const { client } = createDatabase(CONN);
    expect(opts(client).max_lifetime).toBe(1_800);
    await client.end({ timeout: 0 }).catch(() => undefined);
  });

  it('identifies the process in pg_stat_activity', async () => {
    process.env.SERVICE_NAME = 'khilona-worker';
    const { client } = createDatabase(CONN);
    expect(opts(client).connection.application_name).toBe('khilona-worker');
    await client.end({ timeout: 0 }).catch(() => undefined);
  });

  it('prepares statements by default, when talking straight to Postgres', async () => {
    const { client } = createDatabase(CONN);
    expect(opts(client).prepare).toBe(true);
    await client.end({ timeout: 0 }).catch(() => undefined);
  });

  it('disables prepared statements behind a transaction-mode pooler', async () => {
    process.env.DATABASE_PGBOUNCER = 'true';
    const { client } = createDatabase(CONN);
    // Leaving this on would make every query fail with
    // "prepared statement does not exist" once a pooler is introduced.
    expect(opts(client).prepare).toBe(false);
    await client.end({ timeout: 0 }).catch(() => undefined);
  });

  it('lets an explicit option override the environment', async () => {
    const { client } = createDatabase(CONN, {
      max: 25,
      applicationName: 'explicit-name',
      disablePreparedStatements: true,
    });
    expect(opts(client).max).toBe(25);
    expect(opts(client).connection.application_name).toBe('explicit-name');
    expect(opts(client).prepare).toBe(false);
    await client.end({ timeout: 0 }).catch(() => undefined);
  });

  it('reads the pool size from the environment, ignoring nonsense', async () => {
    process.env.DATABASE_POOL_MAX = '30';
    const { client } = createDatabase(CONN);
    expect(opts(client).max).toBe(30);
    await client.end({ timeout: 0 }).catch(() => undefined);

    process.env.DATABASE_POOL_MAX = 'not-a-number';
    const { client: c2 } = createDatabase(CONN);
    expect(opts(c2).max).toBe(10);
    await c2.end({ timeout: 0 }).catch(() => undefined);
  });

  it('allows a worker to raise the statement timeout for long jobs', async () => {
    // Reindexing and bulk imports legitimately exceed the API's 15s ceiling.
    process.env.DATABASE_STATEMENT_TIMEOUT_MS = '120000';
    const { client } = createDatabase(CONN);
    expect(opts(client).connection.statement_timeout).toBe(120_000);
    await client.end({ timeout: 0 }).catch(() => undefined);
  });
});
