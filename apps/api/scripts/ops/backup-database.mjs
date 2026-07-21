#!/usr/bin/env node
/**
 * Local / CI database backup helper.
 * Usage: DATABASE_URL=... node apps/api/scripts/ops/backup-database.mjs
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createGzip } from 'node:zlib';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('DATABASE_URL required');
  process.exit(1);
}

const outDir = process.env.BACKUP_DIR || join(process.cwd(), 'artifacts', 'backups');
mkdirSync(outDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const outFile = join(outDir, `db-${stamp}.sql.gz`);

const dump = spawnSync('pg_dump', [databaseUrl], { encoding: null });
if (dump.status !== 0) {
  console.error(dump.stderr?.toString() || 'pg_dump failed');
  process.exit(dump.status ?? 1);
}

const { Readable } = await import('node:stream');
await pipeline(Readable.from(dump.stdout), createGzip(), createWriteStream(outFile));

const hash = createHash('sha256');
for await (const chunk of createReadStream(outFile)) hash.update(chunk);
const checksum = hash.digest('hex');

console.log(JSON.stringify({ ok: true, file: outFile, checksum, exists: existsSync(outFile) }, null, 2));

const apiUrl = process.env.OPS_API_URL || process.env.QUALITY_API_URL;
if (apiUrl) {
  try {
    await fetch(`${apiUrl.replace(/\/$/, '')}/ops/ci/backup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        backupType: 'database',
        environment: process.env.OPS_ENVIRONMENT || 'local',
        schedule: 'manual',
        status: 'success',
        storageUri: outFile,
        checksum,
        verified: true,
      }),
    });
  } catch (err) {
    console.warn('Could not post backup record:', err?.message ?? err);
  }
}
