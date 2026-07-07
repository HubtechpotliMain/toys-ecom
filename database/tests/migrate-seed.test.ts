import { describe, expect, it } from 'vitest';
import { checkDatabaseHealth, createDatabase } from '../src/index';

const testUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testUrl)('migrate and seed smoke', () => {
  it('connects and passes health check', async () => {
    const { db, client } = createDatabase(testUrl!);
    const health = await checkDatabaseHealth(db);
    expect(health.ok).toBe(true);
    expect(health.latencyMs).toBeGreaterThanOrEqual(0);
    await client.end();
  });
});

describe('migrate-seed without database', () => {
  it('skips integration when TEST_DATABASE_URL is unset', () => {
    if (!testUrl) {
      expect(testUrl).toBeUndefined();
    }
  });
});
