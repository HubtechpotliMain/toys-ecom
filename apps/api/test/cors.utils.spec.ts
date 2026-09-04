import { describe, expect, it } from 'vitest';
import { isAllowedCorsOrigin } from '../src/config/cors.utils';

describe('isAllowedCorsOrigin', () => {
  const allowlist = ['https://toys-ecom-admin.vercel.app'];
  const scoped = { vercelScopes: ['techpotli-servers-projects', 'toys-ecom-admin'] };

  it('allows explicit allowlist origins', () => {
    expect(isAllowedCorsOrigin('https://toys-ecom-admin.vercel.app', allowlist)).toBe(true);
  });

  it('allows this project’s own Vercel preview deployments', () => {
    expect(
      isAllowedCorsOrigin(
        'https://toys-ecom-admin-git-main-techpotli-servers-projects.vercel.app',
        allowlist,
        scoped,
      ),
    ).toBe(true);
    expect(
      isAllowedCorsOrigin(
        'https://toys-ecom-admin-techpotli-servers-projects.vercel.app',
        [],
        scoped,
      ),
    ).toBe(true);
  });

  // The regression that matters: the previous pattern matched *.vercel.app, so
  // anyone could deploy a page to Vercel and be a trusted credentialed origin.
  it('rejects an unrelated Vercel deployment', () => {
    expect(isAllowedCorsOrigin('https://attacker-site.vercel.app', [], scoped)).toBe(false);
    expect(isAllowedCorsOrigin('https://evil.vercel.app', [], scoped)).toBe(false);
  });

  it('trusts no vercel.app origin when no scope is configured', () => {
    expect(isAllowedCorsOrigin('https://anything.vercel.app', [])).toBe(false);
  });

  it('allows khilonajunction.com subdomains', () => {
    expect(isAllowedCorsOrigin('https://admin.khilonajunction.com', [])).toBe(true);
    expect(isAllowedCorsOrigin('https://www.khilonajunction.com', [])).toBe(true);
  });

  it('allows localhost in development', () => {
    expect(isAllowedCorsOrigin('http://localhost:3002', [])).toBe(true);
  });

  it('rejects localhost when it is disallowed for production', () => {
    expect(isAllowedCorsOrigin('http://localhost:3002', [], { allowLocalhost: false })).toBe(false);
    expect(isAllowedCorsOrigin('http://127.0.0.1:8080', [], { allowLocalhost: false })).toBe(false);
  });

  it('rejects a lookalike domain', () => {
    expect(isAllowedCorsOrigin('https://khilonajunction.com.evil.example', [])).toBe(false);
    expect(isAllowedCorsOrigin('https://notkhilonajunction.com', [])).toBe(false);
  });

  it('rejects unknown origins', () => {
    expect(isAllowedCorsOrigin('https://evil.example.com', allowlist)).toBe(false);
  });
});
