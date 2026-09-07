#!/usr/bin/env node
/**
 * One-shot verification for the admin collections 400 + .join crash fixes.
 * Run from repo root:
 *   node scripts/verify-admin-collections-fix.mjs
 * Or:
 *   pnpm exec node scripts/verify-admin-collections-fix.mjs
 */
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const steps = [
  ['pnpm', ['--filter', '@repo/utils', 'build']],
  ['pnpm', ['--filter', '@repo/utils', 'test']],
  ['pnpm', ['--filter', '@toy-ecom/api', 'exec', 'vitest', 'run', 'test/admin-collections-limit.spec.ts', 'test/clamp-limit.spec.ts']],
  ['pnpm', ['--filter', '@toy-ecom/admin', 'test:unit']],
];

let failed = 0;
for (const [cmd, args] of steps) {
  console.log(`\n=== ${cmd} ${args.join(' ')} ===\n`);
  const r = spawnSync(cmd, args, { cwd: root, stdio: 'inherit', shell: true });
  const code = r.status ?? 1;
  if (code !== 0) {
    console.error(`FAILED (${code}): ${cmd} ${args.join(' ')}`);
    failed += 1;
    break;
  }
  console.log(`OK: ${cmd} ${args.join(' ')}`);
}

if (failed) {
  process.exit(1);
}
console.log('\nAll verification steps passed.\n');
