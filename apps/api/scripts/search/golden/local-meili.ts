/**
 * A throwaway Meilisearch for the golden eval: started on 127.0.0.1 with a
 * random key and an empty data folder, stopped and wiped afterwards. It never
 * talks to any hosted engine.
 *
 * The binary is NOT in the repository. Put the official release for this
 * machine at `~/.cache/kj-search-eval/` (or point MEILI_BIN at it):
 *   https://github.com/meilisearch/meilisearch/releases/tag/v1.11.3
 * Keep the version in step with `docker/docker-compose.yml`.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const MEILI_VERSION = '1.11.3';
const CACHE_DIR = join(homedir(), '.cache', 'kj-search-eval');
const PORT = Number(process.env.MEILI_EVAL_PORT ?? 7711);

export interface LocalMeili {
  host: string;
  apiKey: string;
  version: string;
  stop(): Promise<void>;
}

function binaryPath(): string {
  if (process.env.MEILI_BIN) return process.env.MEILI_BIN;
  const name = process.platform === 'win32' ? `meilisearch-v${MEILI_VERSION}.exe` : `meilisearch-v${MEILI_VERSION}`;
  return join(CACHE_DIR, name);
}

async function health(host: string): Promise<boolean> {
  try {
    const res = await fetch(`${host}/health`, { signal: AbortSignal.timeout(1_500) });
    return res.ok;
  } catch {
    return false;
  }
}

export async function startLocalMeili(): Promise<LocalMeili> {
  const bin = binaryPath();
  if (!existsSync(bin)) {
    throw new Error(
      `Meilisearch binary not found at ${bin}. Download the v${MEILI_VERSION} release for this machine from ` +
        `https://github.com/meilisearch/meilisearch/releases/tag/v${MEILI_VERSION} into that path, or set MEILI_BIN.`,
    );
  }
  const host = `http://127.0.0.1:${PORT}`;
  if (await health(host)) {
    throw new Error(`Something already answers on ${host}. Stop it or set MEILI_EVAL_PORT to a free port.`);
  }

  const dataDir = join(CACHE_DIR, `data-${PORT}`);
  rmSync(dataDir, { recursive: true, force: true });
  mkdirSync(dataDir, { recursive: true });
  const apiKey = randomBytes(24).toString('hex');
  const child: ChildProcess = spawn(
    bin,
    [
      '--http-addr',
      `127.0.0.1:${PORT}`,
      '--master-key',
      apiKey,
      '--env',
      'development',
      '--no-analytics',
      '--db-path',
      join(dataDir, 'data.ms'),
      '--dump-dir',
      join(dataDir, 'dumps'),
      '--snapshot-dir',
      join(dataDir, 'snapshots'),
      '--log-level',
      'WARN',
    ],
    { cwd: dataDir, stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true },
  );
  let stderr = '';
  child.stderr?.on('data', (chunk: Buffer) => {
    stderr = (stderr + chunk.toString('utf8')).slice(-2_000);
  });
  let exited = false;
  child.on('exit', () => {
    exited = true;
  });
  // A binary that cannot be started (wrong platform, not executable) reports here, not as an exit.
  child.on('error', (err) => {
    exited = true;
    stderr = `${stderr}\n${err.message}`.trim();
  });

  const stop = async () => {
    if (!exited) {
      child.kill();
      for (let i = 0; i < 50 && !exited; i++) await new Promise((done) => setTimeout(done, 100));
    }
    rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  };

  for (let i = 0; i < 100; i++) {
    if (exited) {
      await stop();
      throw new Error(`Meilisearch could not start: ${stderr.trim()}`);
    }
    if (await health(host)) {
      const res = await fetch(`${host}/version`, { headers: { authorization: `Bearer ${apiKey}` } });
      const version = ((await res.json()) as { pkgVersion?: string }).pkgVersion ?? 'unknown';
      return { host, apiKey, version, stop };
    }
    await new Promise((done) => setTimeout(done, 200));
  }
  await stop();
  throw new Error(`Meilisearch did not become healthy on ${host}: ${stderr.trim()}`);
}
