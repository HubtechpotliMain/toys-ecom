#!/usr/bin/env node
import { readFileSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(resolve(__dirname, '../package.json'));

function loadEnv() {
  const envPath = resolve(__dirname, '../../.env');
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, 'utf-8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!process.env[key]) process.env[key] = value;
  }
}

loadEnv();
const url = process.env.REDIS_URL;
if (!url) {
  console.log(JSON.stringify({ skipped: true, reason: 'no REDIS_URL' }));
  process.exit(0);
}

const Redis = require('ioredis');
const r = new Redis(url, {
  maxRetriesPerRequest: 1,
  connectTimeout: 5_000,
  lazyConnect: true,
  enableOfflineQueue: false,
});

try {
  await r.connect();
  let cursor = '0';
  let n = 0;
  do {
    const [next, keys] = await r.scan(cursor, 'MATCH', 'catalog:*', 'COUNT', 200);
    cursor = next;
    if (keys.length) {
      await r.del(...keys);
      n += keys.length;
    }
  } while (cursor !== '0');
  console.log(JSON.stringify({ clearedCatalogKeys: n }));
} catch (err) {
  console.log(JSON.stringify({ skipped: true, error: String(err?.message ?? err) }));
} finally {
  try {
    await r.quit();
  } catch {
    r.disconnect();
  }
}
