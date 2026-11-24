import { createSign } from 'crypto';

/**
 * Pure helpers for the Google integrations: service-account sign-in and the
 * rules that turn Search Console rows into a short list of opportunities.
 * No network here.
 */

export interface ServiceAccount {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

export const GOOGLE_SCOPES = [
  'https://www.googleapis.com/auth/webmasters.readonly',
  'https://www.googleapis.com/auth/analytics.readonly',
];

/** Accepts the key file as raw JSON or base64 of it (easier to paste into a hosting dashboard). */
export function parseServiceAccount(raw: string | undefined | null): ServiceAccount | null {
  if (!raw?.trim()) return null;
  const attempts = [raw.trim()];
  try {
    attempts.push(Buffer.from(raw.trim(), 'base64').toString('utf8'));
  } catch {
    /* not base64 */
  }
  for (const text of attempts) {
    try {
      const json = JSON.parse(text) as Partial<ServiceAccount>;
      if (typeof json.client_email === 'string' && typeof json.private_key === 'string' && json.private_key.includes('PRIVATE KEY')) {
        return { client_email: json.client_email, private_key: json.private_key.replace(/\\n/g, '\n'), token_uri: json.token_uri };
      }
    } catch {
      /* try the next form */
    }
  }
  return null;
}

const b64url = (input: Buffer | string) => Buffer.from(input).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

/** The signed assertion exchanged for an access token (RFC 7523). Valid for one hour. */
export function buildJwtAssertion(account: ServiceAccount, scopes: string[], nowSeconds = Math.floor(Date.now() / 1000)): string {
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(
    JSON.stringify({
      iss: account.client_email,
      scope: scopes.join(' '),
      aud: account.token_uri ?? 'https://oauth2.googleapis.com/token',
      iat: nowSeconds,
      exp: nowSeconds + 3600,
    }),
  );
  const signer = createSign('RSA-SHA256');
  signer.update(`${header}.${claims}`);
  return `${header}.${claims}.${b64url(signer.sign(account.private_key))}`;
}

export interface SearchRow {
  key: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export function toSearchRows(rows: unknown): SearchRow[] {
  if (!Array.isArray(rows)) return [];
  return rows
    .map((r) => {
      const row = (r ?? {}) as { keys?: unknown[]; clicks?: number; impressions?: number; ctr?: number; position?: number };
      return {
        key: String(row.keys?.[0] ?? ''),
        clicks: Number(row.clicks ?? 0),
        impressions: Number(row.impressions ?? 0),
        ctr: Number(row.ctr ?? 0),
        position: Number(row.position ?? 0),
      };
    })
    .filter((r) => r.key);
}

export interface SearchOpportunity {
  kind: 'low_ctr' | 'striking_distance' | 'declining' | 'growing';
  key: string;
  detail: string;
  clicks: number;
  impressions: number;
  position: number;
}

/**
 * A short, ranked list of where to look. These are prompts for a person, not
 * verdicts: a low click-through rate can be right for the query, and a
 * position change over one period can be noise.
 */
export function findOpportunities(current: SearchRow[], previous: SearchRow[], limitPerKind = 10): SearchOpportunity[] {
  const prev = new Map(previous.map((r) => [r.key, r]));
  const pct = (n: number) => `${(n * 100).toFixed(1)}%`;
  const top = (list: SearchOpportunity[], by: (o: SearchOpportunity) => number) => list.sort((a, b) => by(b) - by(a)).slice(0, limitPerKind);

  const lowCtr = top(
    current
      .filter((r) => r.impressions >= 200 && r.position <= 10 && r.ctr < 0.015)
      .map((r) => ({ kind: 'low_ctr' as const, key: r.key, clicks: r.clicks, impressions: r.impressions, position: r.position, detail: `${r.impressions} impressions at position ${r.position.toFixed(1)}, click-through ${pct(r.ctr)}. Review the title and description.` })),
    (o) => o.impressions,
  );
  const striking = top(
    current
      .filter((r) => r.impressions >= 100 && r.position > 10 && r.position <= 20)
      .map((r) => ({ kind: 'striking_distance' as const, key: r.key, clicks: r.clicks, impressions: r.impressions, position: r.position, detail: `Position ${r.position.toFixed(1)} with ${r.impressions} impressions: just off page one.` })),
    (o) => o.impressions,
  );
  const moved = current
    .map((r) => ({ r, p: prev.get(r.key) }))
    .filter((x): x is { r: SearchRow; p: SearchRow } => Boolean(x.p) && Math.max(x.r.clicks, x.p!.clicks) >= 10);
  const declining = top(
    moved
      .filter(({ r, p }) => r.clicks < p.clicks * 0.7)
      .map(({ r, p }) => ({ kind: 'declining' as const, key: r.key, clicks: r.clicks, impressions: r.impressions, position: r.position, detail: `Clicks ${p.clicks} → ${r.clicks}; position ${p.position.toFixed(1)} → ${r.position.toFixed(1)}.` })),
    (o) => o.impressions,
  );
  const growing = top(
    moved
      .filter(({ r, p }) => r.clicks > p.clicks * 1.3)
      .map(({ r, p }) => ({ kind: 'growing' as const, key: r.key, clicks: r.clicks, impressions: r.impressions, position: r.position, detail: `Clicks ${p.clicks} → ${r.clicks}.` })),
    (o) => o.clicks,
  );
  return [...lowCtr, ...striking, ...declining, ...growing];
}

export function totals(rows: SearchRow[]): { clicks: number; impressions: number; ctr: number; position: number } {
  const clicks = rows.reduce((n, r) => n + r.clicks, 0);
  const impressions = rows.reduce((n, r) => n + r.impressions, 0);
  const weighted = rows.reduce((n, r) => n + r.position * r.impressions, 0);
  return { clicks, impressions, ctr: impressions ? clicks / impressions : 0, position: impressions ? weighted / impressions : 0 };
}

/** Two back-to-back windows ending three days ago (Search Console data lags by about that much). */
export function reportWindows(days: number, today = new Date()): { current: [string, string]; previous: [string, string] } {
  const day = 86_400_000;
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const end = new Date(today.getTime() - 3 * day);
  const start = new Date(end.getTime() - (days - 1) * day);
  const prevEnd = new Date(start.getTime() - day);
  const prevStart = new Date(prevEnd.getTime() - (days - 1) * day);
  return { current: [iso(start), iso(end)], previous: [iso(prevStart), iso(prevEnd)] };
}
