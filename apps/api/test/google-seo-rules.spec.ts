import { createVerify, generateKeyPairSync } from 'crypto';
import { describe, expect, it } from 'vitest';
import {
  GOOGLE_SCOPES,
  buildJwtAssertion,
  findOpportunities,
  parseServiceAccount,
  reportWindows,
  toSearchRows,
  totals,
  type SearchRow,
} from '../src/modules/seo/google/google-seo.rules';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const keyFile = JSON.stringify({ type: 'service_account', client_email: 'seo-reader@example.iam.gserviceaccount.com', private_key: pem });

const row = (key: string, clicks: number, impressions: number, position: number): SearchRow => ({ key, clicks, impressions, ctr: impressions ? clicks / impressions : 0, position });

describe('service account', () => {
  it('reads the key file as raw JSON or base64, and rejects anything else', () => {
    expect(parseServiceAccount(keyFile)?.client_email).toBe('seo-reader@example.iam.gserviceaccount.com');
    expect(parseServiceAccount(Buffer.from(keyFile).toString('base64'))?.client_email).toBe('seo-reader@example.iam.gserviceaccount.com');
    expect(parseServiceAccount('')).toBeNull();
    expect(parseServiceAccount('not a key')).toBeNull();
    expect(parseServiceAccount(JSON.stringify({ client_email: 'a@b.c', private_key: 'nope' }))).toBeNull();
  });

  it('builds a one-hour, read-only assertion that verifies against the public key', () => {
    const account = parseServiceAccount(keyFile)!;
    const jwt = buildJwtAssertion(account, GOOGLE_SCOPES, 1_800_000_000);
    const [header, claims, signature] = jwt.split('.');
    const decode = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
    expect(decode(header!)).toEqual({ alg: 'RS256', typ: 'JWT' });
    const c = decode(claims!);
    expect(c).toMatchObject({ iss: account.client_email, aud: 'https://oauth2.googleapis.com/token', iat: 1_800_000_000, exp: 1_800_003_600 });
    expect(c.scope.split(' ').every((s: string) => s.endsWith('.readonly'))).toBe(true);
    const verifier = createVerify('RSA-SHA256');
    verifier.update(`${header}.${claims}`);
    expect(verifier.verify(publicKey, Buffer.from(signature!, 'base64url'))).toBe(true);
  });
});

describe('search console rows', () => {
  it('maps API rows and ignores malformed ones', () => {
    expect(toSearchRows([{ keys: ['/a'], clicks: 3, impressions: 100, ctr: 0.03, position: 4.2 }, { clicks: 1 }, null])).toEqual([row('/a', 3, 100, 4.2)]);
    expect(toSearchRows(undefined)).toEqual([]);
  });

  it('totals clicks and impressions with an impression-weighted position', () => {
    const t = totals([row('/a', 10, 100, 2), row('/b', 0, 300, 10)]);
    expect(t).toMatchObject({ clicks: 10, impressions: 400 });
    expect(t.ctr).toBeCloseTo(0.025);
    expect(t.position).toBeCloseTo(8);
  });

  it('finds low click-through, near-page-one, declining and growing entries', () => {
    const current = [row('/low-ctr', 2, 900, 6), row('/page-two', 1, 400, 14), row('/falling', 20, 800, 5), row('/rising', 60, 900, 3), row('/quiet', 1, 20, 30)];
    const previous = [row('/falling', 50, 900, 3), row('/rising', 30, 700, 4), row('/quiet', 2, 30, 28)];
    const found = findOpportunities(current, previous);
    const kinds = (key: string) => found.filter((o) => o.key === key).map((o) => o.kind);
    expect(kinds('/low-ctr')).toEqual(['low_ctr']);
    expect(kinds('/page-two')).toEqual(['striking_distance']);
    expect(kinds('/falling')).toEqual(['declining']);
    expect(kinds('/rising')).toEqual(['growing']);
    // Too little data to say anything about.
    expect(kinds('/quiet')).toEqual([]);
  });

  it('reports nothing as declining when there is no earlier period to compare', () => {
    expect(findOpportunities([row('/a', 50, 500, 3)], []).filter((o) => o.kind === 'declining' || o.kind === 'growing')).toEqual([]);
  });
});

describe('reportWindows', () => {
  it('gives two adjacent 28-day windows ending three days ago', () => {
    const w = reportWindows(28, new Date('2026-11-24T10:00:00Z'));
    expect(w.current).toEqual(['2026-10-25', '2026-11-21']);
    expect(w.previous).toEqual(['2026-09-27', '2026-10-24']);
  });
});
