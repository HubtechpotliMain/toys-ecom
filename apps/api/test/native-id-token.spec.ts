import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSign, generateKeyPairSync } from 'crypto';
import { NativeIdTokenService } from '../src/modules/security/engines/native-id-token.service';

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...(publicKey.export({ format: 'jwk' }) as Record<string, string>), kid: 'kid-1', alg: 'RS256', use: 'sig' };
const otherKeys = generateKeyPairSync('rsa', { modulusLength: 2048 });

function b64url(input: Buffer | string) {
  return Buffer.from(input).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function sign(payload: Record<string, unknown>, opts: { kid?: string; alg?: string; key?: typeof privateKey } = {}) {
  const header = { alg: opts.alg ?? 'RS256', kid: opts.kid ?? 'kid-1', typ: 'JWT' };
  const data = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(payload))}`;
  const signer = createSign('RSA-SHA256');
  signer.update(data);
  const sig = signer.sign(opts.key ?? privateKey);
  return `${data}.${b64url(sig)}`;
}

const now = () => Math.floor(Date.now() / 1000);

function service(config: { google?: string[]; apple?: string[] } = { google: ['ios-client-id', 'android-client-id'], apple: ['com.khilonajunction.app'] }) {
  return new NativeIdTokenService({
    nativeOAuth: { googleClientIds: config.google ?? [], appleAudiences: config.apple ?? [] },
  } as never);
}

describe('NativeIdTokenService', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ keys: [jwk] }) });
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  const googleClaims = () => ({
    iss: 'https://accounts.google.com',
    aud: 'android-client-id',
    sub: 'g-123',
    email: 'Parent@Example.com',
    email_verified: true,
    name: 'Parent Name',
    picture: 'https://lh3.example/p.jpg',
    iat: now() - 10,
    exp: now() + 3600,
  });

  it('verifies a Google token and normalises the identity', async () => {
    const id = await service().verify('google', sign(googleClaims()));
    expect(id).toMatchObject({ provider: 'google', providerUserId: 'g-123', email: 'parent@example.com', displayName: 'Parent Name', emailVerified: true });
    expect(fetchMock).toHaveBeenCalledWith('https://www.googleapis.com/oauth2/v3/certs', expect.anything());
  });

  it('rejects a token signed by a different key', async () => {
    await expect(service().verify('google', sign(googleClaims(), { key: otherKeys.privateKey }))).rejects.toThrow(/signature/);
  });

  it('rejects an audience that is not one of the configured app client ids', async () => {
    await expect(service().verify('google', sign({ ...googleClaims(), aud: 'someone-elses-client' }))).rejects.toThrow(/audience/);
  });

  it('rejects wrong issuer, expiry and unverified email', async () => {
    await expect(service().verify('google', sign({ ...googleClaims(), iss: 'https://evil.example' }))).rejects.toThrow(/issuer/);
    await expect(service().verify('google', sign({ ...googleClaims(), exp: now() - 600 }))).rejects.toThrow(/expired/);
    await expect(service().verify('google', sign({ ...googleClaims(), email_verified: false }))).rejects.toThrow(/not verified/);
  });

  it('rejects alg=none and unknown kids even after a JWKS refresh', async () => {
    await expect(service().verify('google', sign(googleClaims(), { alg: 'none' }))).rejects.toThrow(/Unsupported/);
    await expect(service().verify('google', sign(googleClaims(), { kid: 'kid-unknown' }))).rejects.toThrow(/Unknown signing key/);
    // One cached fetch + one forced refresh for the unknown kid.
    expect(fetchMock.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it('verifies an Apple token against the bundle id and uses the forwarded name', async () => {
    const id = await service().verify(
      'apple',
      sign({ iss: 'https://appleid.apple.com', aud: 'com.khilonajunction.app', sub: 'apple-1', email: 'a@privaterelay.appleid.com', email_verified: 'true', iat: now(), exp: now() + 600 }),
      { fullName: 'Asha Rao' },
    );
    expect(id.provider).toBe('apple');
    expect(id.displayName).toBe('Asha Rao');
    expect(fetchMock).toHaveBeenCalledWith('https://appleid.apple.com/auth/keys', expect.anything());
  });

  it('refuses when the provider is not configured', async () => {
    await expect(service({ google: [], apple: [] }).verify('google', sign(googleClaims()))).rejects.toThrow(/not configured/);
  });

  it('refuses malformed tokens without calling the network', async () => {
    await expect(service().verify('google', 'not-a-jwt')).rejects.toThrow(/Malformed/);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
