import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const isWin = process.platform === 'win32';
const ports = [3000, 3001, 3002];

function killPortsWindows() {
  for (const port of ports) {
    const find = spawnSync('netstat', ['-ano'], { encoding: 'utf8' });
    if (find.error) continue;

    const pids = new Set();
    for (const line of find.stdout.split('\n')) {
      if (!line.includes(`:${port}`) || !line.includes('LISTENING')) continue;
      const pid = line.trim().split(/\s+/).pop();
      if (pid && /^\d+$/.test(pid) && pid !== '0') pids.add(pid);
    }

    for (const pid of pids) {
      spawnSync('taskkill', ['/pid', pid, '/f', '/t'], { stdio: 'ignore' });
    }
  }
}

function killPortsUnix() {
  for (const port of ports) {
    spawnSync('sh', ['-c', `lsof -ti:${port} | xargs kill -9 2>/dev/null || true`], { stdio: 'inherit' });
  }
}

console.log(`Stopping processes on ports ${ports.join(', ')}...`);
if (isWin) killPortsWindows();
else killPortsUnix();
console.log('Done.');
