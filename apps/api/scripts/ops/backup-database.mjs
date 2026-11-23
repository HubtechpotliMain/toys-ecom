#!/usr/bin/env node
/**
 * Local database backup helper.
 * Usage: DATABASE_URL=... node apps/api/scripts/ops/backup-database.mjs
 *
 * Writes a pg_dump custom-format file (compressed, restorable with pg_restore)
 * and checks that pg_restore can read it before reporting success.
 *
 * pg_dump writes straight to the file. The previous version buffered the whole
 * dump in memory through spawnSync, whose 1 MiB default buffer made it fail on
 * any real database.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('DATABASE_URL required');
  process.exit(1);
}

const outDir = process.env.BACKUP_DIR || join(process.cwd(), 'artifacts', 'backups');
mkdirSync(outDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const outFile = join(outDir, `db-${stamp}.dump`);

const dump = spawnSync(
  'pg_dump',
  ['--format=custom', '--compress=9', '--no-owner', '--no-privileges', `--file=${outFile}`, databaseUrl],
  { stdio: ['ignore', 'inherit', 'inherit'] },
);
if (dump.error || dump.status !== 0) {
  console.error(dump.error?.message || `pg_dump exited with ${dump.status}`);
  process.exit(dump.status || 1);
}

const list = spawnSync('pg_restore', ['--list', outFile], { maxBuffer: 64 * 1024 * 1024 });
if (list.error || list.status !== 0) {
  console.error(list.error?.message || list.stderr?.toString() || 'pg_restore --list failed');
  process.exit(list.status || 1);
}
const tables = (list.stdout.toString().match(/ TABLE DATA /g) || []).length;

const hash = createHash('sha256');
for await (const chunk of createReadStream(outFile)) hash.update(chunk);
const checksum = hash.digest('hex');
const sizeBytes = statSync(outFile).size;

console.log(JSON.stringify({ ok: true, file: outFile, sizeBytes, tables, checksum }, null, 2));
console.log(`Restore with: pg_restore --no-owner --dbname "$TARGET_URL" "${outFile}"`);
