import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, unlinkSync } from 'node:fs';
import net from 'node:net';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const isWin = process.platform === 'win32';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(join(root, 'package.json'));
const apiDir = join(root, 'apps/api');
const webDir = join(root, 'apps/web');
const adminDir = join(root, 'apps/admin');
const apiDistMain = join(apiDir, 'dist/main.js');
const apiTsBuildInfo = join(apiDir, 'tsconfig.build.tsbuildinfo');

const bins = {
  tsc: require.resolve('typescript/lib/tsc.js'),
  nest: require.resolve('@nestjs/cli/bin/nest.js'),
  next: require.resolve('next/dist/bin/next'),
};

const DEV_PORTS = [3000, 3001, 3002];

function isPortInUse(port) {
  return new Promise((resolve) => {
    const tester = net
      .createServer()
      .once('error', () => resolve(true))
      .once('listening', () => tester.close(() => resolve(false)))
      .listen(port, '127.0.0.1');
  });
}

async function ensurePortsFree() {
  const busy = [];
  for (const port of DEV_PORTS) {
    if (await isPortInUse(port)) busy.push(port);
  }
  if (busy.length > 0) {
    console.error(`\nPorts already in use: ${busy.join(', ')}`);
    console.error('Run: pnpm dev:kill');
    console.error('Then: pnpm dev:all\n');
    process.exit(1);
  }
}

const children = [];

/** Run a Node script directly — no shell, works with paths containing spaces */
function runNode(script, args, cwd = root) {
  const result = spawnSync(process.execPath, [script, ...args], {
    cwd,
    stdio: 'inherit',
    env: process.env,
  });

  if (result.error) {
    console.error(`\nFailed to run: ${script}`);
    console.error(result.error.message);
    process.exit(1);
  }
  if (result.status !== 0) {
    console.error(`\nCommand failed (exit ${result.status}): ${script} ${args.join(' ')}`);
    process.exit(result.status ?? 1);
  }
}

function startNode(label, script, args, cwd) {
  const child = spawn(process.execPath, [script, ...args], {
    cwd,
    stdio: 'inherit',
    env: process.env,
    detached: false,
  });

  child.on('error', (err) => {
    console.error(`[${label}] failed to start:`, err.message);
    shutdown(1);
  });

  child.on('exit', (code, signal) => {
    if (signal) {
      console.error(`[${label}] stopped (${signal})`);
      shutdown(1);
      return;
    }
    if (code && code !== 0) {
      console.error(`[${label}] exited with code ${code}`);
      shutdown(code);
    }
  });

  children.push(child);
}

function shutdown(code = 0) {
  for (const child of children) {
    if (child.killed || child.exitCode !== null) continue;
    try {
      if (isWin) {
        spawnSync('taskkill', ['/pid', String(child.pid), '/f', '/t'], { stdio: 'ignore' });
      } else {
        child.kill('SIGTERM');
      }
    } catch {
      // already stopped
    }
  }
  process.exit(code);
}

async function main() {
  console.log('Building workspace packages...\n');
  runNode(bins.tsc, [], join(root, 'packages/types'));
  runNode(bins.tsc, [], join(root, 'packages/utils'));
  runNode(bins.tsc, [], join(root, 'database'));

  console.log('\nBuilding API...\n');
  if (existsSync(apiTsBuildInfo)) unlinkSync(apiTsBuildInfo);
  runNode(bins.nest, ['build'], apiDir);

  if (!existsSync(apiDistMain)) {
    console.error('API build failed: dist/main.js not found');
    process.exit(1);
  }

  await ensurePortsFree();

  console.log('\nStarting Khilona Junction dev servers...\n');
  console.log('  API:   http://localhost:3001/v1');
  console.log('  Web:   http://localhost:3000');
  console.log('  Admin: http://localhost:3002\n');
  console.log('Press Ctrl+C to stop all servers.\n');

  startNode('API', bins.nest, ['start', '--watch'], apiDir);
  startNode('WEB', bins.next, ['dev', '--port', '3000'], webDir);
  startNode('ADMIN', bins.next, ['dev', '--port', '3002'], adminDir);

  process.on('SIGINT', () => shutdown(0));
  process.on('SIGTERM', () => shutdown(0));
}

main().catch((err) => {
  console.error('\n[dev.mjs] Fatal error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
