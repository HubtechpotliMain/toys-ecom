import { redact } from '../logger';

describe('log redaction', () => {
  it('masks credential-like keys and JWT/Bearer values at any depth', () => {
    const out = redact({
      email: 'a@b.c',
      phone: '9999999999',
      nested: { accessToken: 'ey.abc.def', refresh_token: 'r', authorization: 'Bearer x', otpCode: '123456', safe: 'ok' },
      list: [{ password: 'p' }],
      raw: 'Bearer abcdef',
      jwt: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig',
      orderId: 'o-1',
    }) as Record<string, unknown>;
    expect(out['email']).toBe('[redacted]');
    expect(out['phone']).toBe('[redacted]');
    expect((out['nested'] as Record<string, unknown>)['accessToken']).toBe('[redacted]');
    expect((out['nested'] as Record<string, unknown>)['refresh_token']).toBe('[redacted]');
    expect((out['nested'] as Record<string, unknown>)['authorization']).toBe('[redacted]');
    expect((out['nested'] as Record<string, unknown>)['otpCode']).toBe('[redacted]');
    expect((out['nested'] as Record<string, unknown>)['safe']).toBe('ok');
    expect((out['list'] as Record<string, unknown>[])[0]!['password']).toBe('[redacted]');
    expect(out['raw']).toBe('[redacted]');
    expect(out['jwt']).toBe('[redacted]');
    expect(out['orderId']).toBe('o-1');
  });

  it('truncates very long strings and bounds depth', () => {
    const long = 'x'.repeat(2000);
    expect((redact({ note: long }) as Record<string, string>)['note']!.length).toBeLessThan(600);
    const deep = { a: { b: { c: { d: { e: { f: 1 } } } } } };
    expect(JSON.stringify(redact(deep))).toContain('[depth]');
  });
});
