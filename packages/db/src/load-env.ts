import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';

export function loadEnv() {
  const envPath = resolve(__dirname, '../../../.env');
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, 'utf-8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim();
    if (!process.env[key]) process.env[key] = value;
  }
}

export function getDatabaseUrl(): string {
  loadEnv();
  return process.env['DATABASE_URL'] ?? 'postgresql://toy:toy@localhost:5432/toy_ecom';
}
