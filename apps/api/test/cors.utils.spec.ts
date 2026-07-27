import { describe, expect, it } from 'vitest';
import { isAllowedCorsOrigin } from '../src/config/cors.utils';

describe('isAllowedCorsOrigin', () => {
  const allowlist = ['https://toys-ecom-admin.vercel.app'];

  it('allows explicit allowlist origins', () => {
    expect(isAllowedCorsOrigin('https://toys-ecom-admin.vercel.app', allowlist)).toBe(true);
  });

  it('allows any Vercel preview deployment URL', () => {
    expect(
      isAllowedCorsOrigin(
        'https://toys-ecom-admin-git-main-techpotli-servers-projects.vercel.app',
        allowlist,
      ),
    ).toBe(true);
    expect(
      isAllowedCorsOrigin('https://toys-ecom-admin-techpotli-servers-projects.vercel.app', []),
    ).toBe(true);
  });

  it('allows khilonajunction.com subdomains', () => {
    expect(isAllowedCorsOrigin('https://admin.khilonajunction.com', [])).toBe(true);
    expect(isAllowedCorsOrigin('https://www.khilonajunction.com', [])).toBe(true);
  });

  it('allows localhost dev origins', () => {
    expect(isAllowedCorsOrigin('http://localhost:3002', [])).toBe(true);
  });

  it('rejects unknown origins', () => {
    expect(isAllowedCorsOrigin('https://evil.example.com', allowlist)).toBe(false);
  });
});
