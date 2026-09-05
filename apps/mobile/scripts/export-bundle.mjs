#!/usr/bin/env node
/* eslint-disable no-console */
/**
 * `pnpm build` for the mobile app in CI: exports the Hermes-ready JS bundle
 * for both platforms (no native toolchain needed) and enforces a size budget
 * so a stray heavy dependency fails the PR instead of the store review.
 *
 * Runs the Expo CLI through Node directly (no shell), so it behaves the same
 * on Windows, macOS, Linux and inside sandboxes.
 */
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, readdirSync, rmSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const out = join(root, 'dist');
const BUDGET_BYTES = Number(process.env.MOBILE_BUNDLE_BUDGET_BYTES ?? 8 * 1024 * 1024);

const require = createRequire(import.meta.url);
const expoCli = require.resolve('expo/bin/cli', { paths: [root] });

if (existsSync(out)) rmSync(out, { recursive: true, force: true });

const platforms = (process.env.MOBILE_EXPORT_PLATFORMS ?? 'android,ios').split(',').map((p) => p.trim()).filter(Boolean);
const args = [expoCli, 'export', '--output-dir', 'dist'];
for (const p of platforms) args.push('--platform', p);

const res = spawnSync(process.execPath, args, {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, CI: '1', EXPO_NO_TELEMETRY: '1' },
});
if (res.status !== 0) {
  console.error(`expo export failed (${res.status ?? res.signal})`);
  process.exit(res.status ?? 1);
}

function walk(dir) {
  let total = 0;
  const files = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const s = statSync(full);
    if (s.isDirectory()) {
      const sub = walk(full);
      total += sub.total;
      files.push(...sub.files);
    } else if (/\.(hbc|js|bundle)$/.test(entry)) {
      total += s.size;
      files.push({ file: full.replace(root, ''), size: s.size });
    }
  }
  return { total, files };
}

const { total, files } = walk(out);
files.sort((a, b) => b.size - a.size);
for (const f of files.slice(0, 6)) console.log(`${(f.size / 1024).toFixed(0).padStart(7)} KB  ${f.file}`);
console.log(`JS bundle total: ${(total / 1024 / 1024).toFixed(2)} MB (budget ${(BUDGET_BYTES / 1024 / 1024).toFixed(2)} MB, ${platforms.length} platform(s))`);
if (total > BUDGET_BYTES * platforms.length) {
  console.error('Bundle size budget exceeded');
  process.exit(1);
}
