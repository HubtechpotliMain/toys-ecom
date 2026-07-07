import { spawn, execSync } from 'node:child_process';
import { existsSync, unlinkSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const apiDir = join(root, 'apps/api');
const apiDistMain = join(apiDir, 'dist/main.js');
const apiTsBuildInfo = join(apiDir, 'tsconfig.build.tsbuildinfo');

console.log('Building workspace packages...\n');
execSync('pnpm --filter @repo/types build && pnpm --filter @repo/utils build && pnpm --filter @repo/database build', {
  cwd: root,
  stdio: 'inherit',
  shell: true,
});

console.log('Building API...\n');
if (existsSync(apiTsBuildInfo)) unlinkSync(apiTsBuildInfo);
execSync('npx nest build', { cwd: apiDir, stdio: 'inherit', shell: true });

if (!existsSync(apiDistMain)) {
  console.error('API build failed: dist/main.js not found');
  process.exit(1);
}

const apps = [
  { name: 'API', cwd: apiDir, args: ['nest', 'start', '--watch'] },
  { name: 'WEB', cwd: join(root, 'apps/web'), args: ['next', 'dev', '--port', '3000'] },
  { name: 'ADMIN', cwd: join(root, 'apps/admin'), args: ['next', 'dev', '--port', '3002'] },
];

console.log('\nStarting Toy E-com dev servers...\n');
console.log('  API:   http://localhost:3001/v1');
console.log('  Web:   http://localhost:3000');
console.log('  Admin: http://localhost:3002\n');

for (const app of apps) {
  const child = spawn('npx', app.args, {
    cwd: app.cwd,
    stdio: 'inherit',
    shell: true,
    env: { ...process.env },
  });

  child.on('exit', (code) => {
    if (code && code !== 0) {
      console.error(`[${app.name}] exited with code ${code}`);
      process.exit(code);
    }
  });
}

process.on('SIGINT', () => process.exit(0));
