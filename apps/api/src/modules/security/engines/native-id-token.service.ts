import { Injectable, Logger, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { createPublicKey, verify as cryptoVerify, type JsonWebKey } from 'crypto';
import { AppConfigService } from '../../../config/config.service';

export const NATIVE_OAUTH_PROVIDERS = ['google', 'apple'] as const;
export type NativeOAuthProvider = (typeof NATIVE_OAUTH_PROVIDERS)[number];

export interface VerifiedIdentity {
  provider: NativeOAuthProvider;
  providerUserId: string;
  email: string;
  emailVerified: boolean;
  displayName?: string;
  avatarUrl?: string;
  raw: Record<string, unknown>;
}

interface JwksDoc {
  keys: Array<JsonWebKey & { kid?: string; alg?: string; use?: string }>;
}

const PROVIDER_CONFIG: Record<
  NativeOAuthProvider,
  { jwksUri: string; issuers: string[]; algs: string[] }
> = {
  google: {
    jwksUri: 'https://www.googleapis.com/oauth2/v3/certs',
    issuers: ['https://accounts.google.com', 'accounts.google.com'],
    algs: ['RS256'],
  },
  apple: {
    jwksUri: 'https://appleid.apple.com/auth/keys',
    issuers: ['https://appleid.apple.com'],
    algs: ['RS256'],
  },
};

const JWKS_TTL_MS = 10 * 60 * 1000;
const FETCH_TIMEOUT_MS = 5_000;
/** Allowed clock skew when checking `exp`/`iat`. */
const CLOCK_SKEW_SECONDS = 60;

function b64urlToBuffer(input: string): Buffer {
  const pad = input.length % 4 === 0 ? '' : '='.repeat(4 - (input.length % 4));
  return Buffer.from(input.replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64');
}

/**
 * Verifies provider-issued ID tokens for native sign-in without adding a JWT
 * library: Node's `crypto` can import a JWK directly and verify RS256.
 *
 * What is checked, in order: token shape → `alg` allowed → key by `kid` from a
 * cached JWKS (refetched once on a miss, so key rotation works) → signature →
 * `iss` → `aud` against the configured mobile client ids → `exp`/`iat` → an
 * email claim. Only after all of that is a single claim trusted.
 */
@Injectable()
export class NativeIdTokenService {
  private readonly logger = new Logger(NativeIdTokenService.name);
  private readonly jwksCache = new Map<NativeOAuthProvider, { fetchedAt: number; keys: JwksDoc['keys'] }>();

  constructor(private readonly config: AppConfigService) {}

  private audiencesFor(provider: NativeOAuthProvider): string[] {
    const native = this.config.nativeOAuth;
    const list = provider === 'google' ? native.googleClientIds : native.appleAudiences;
    return list.filter(Boolean);
  }

  isConfigured(provider: NativeOAuthProvider): boolean {
    return this.audiencesFor(provider).length > 0;
  }

  private async fetchJwks(provider: NativeOAuthProvider, force = false): Promise<JwksDoc['keys']> {
    const cached = this.jwksCache.get(provider);
    if (!force && cached && Date.now() - cached.fetchedAt < JWKS_TTL_MS) return cached.keys;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const res = await fetch(PROVIDER_CONFIG[provider].jwksUri, { signal: controller.signal });
      if (!res.ok) throw new Error(`JWKS fetch failed: ${res.status}`);
      const doc = (await res.json()) as JwksDoc;
      if (!Array.isArray(doc.keys)) throw new Error('JWKS malformed');
      this.jwksCache.set(provider, { fetchedAt: Date.now(), keys: doc.keys });
      return doc.keys;
    } catch (err) {
      // A stale cache is better than no sign-in during a short provider blip.
      if (cached) return cached.keys;
      this.logger.error(`Unable to load ${provider} signing keys: ${err instanceof Error ? err.message : err}`);
      throw new ServiceUnavailableException('Sign-in provider is temporarily unavailable. Please try again.');
    } finally {
      clearTimeout(timer);
    }
  }

  private async findKey(provider: NativeOAuthProvider, kid: string) {
    let keys = await this.fetchJwks(provider);
    let key = keys.find((k) => k.kid === kid);
    if (!key) {
      keys = await this.fetchJwks(provider, true);
      key = keys.find((k) => k.kid === kid);
    }
    return key ?? null;
  }

  async verify(
    provider: NativeOAuthProvider,
    idToken: string,
    hints: { fullName?: string } = {},
  ): Promise<VerifiedIdentity> {
    const audiences = this.audiencesFor(provider);
    if (!audiences.length) {
      throw new ServiceUnavailableException(`${provider} native sign-in is not configured`);
    }

    const parts = idToken.split('.');
    if (parts.length !== 3) throw new UnauthorizedException('Malformed identity token');
    const [h, p, sig] = parts as [string, string, string];

    let header: { alg?: string; kid?: string };
    let payload: Record<string, unknown>;
    try {
      header = JSON.parse(b64urlToBuffer(h).toString('utf8')) as { alg?: string; kid?: string };
      payload = JSON.parse(b64urlToBuffer(p).toString('utf8')) as Record<string, unknown>;
    } catch {
      throw new UnauthorizedException('Malformed identity token');
    }

    const cfg = PROVIDER_CONFIG[provider];
    if (!header.alg || !cfg.algs.includes(header.alg) || !header.kid) {
      throw new UnauthorizedException('Unsupported identity token');
    }

    const jwk = await this.findKey(provider, header.kid);
    if (!jwk) throw new UnauthorizedException('Unknown signing key');

    let valid = false;
    try {
      const publicKey = createPublicKey({ key: jwk, format: 'jwk' });
      valid = cryptoVerify('sha256', Buffer.from(`${h}.${p}`), publicKey, b64urlToBuffer(sig));
    } catch {
      valid = false;
    }
    if (!valid) throw new UnauthorizedException('Identity token signature is invalid');

    const iss = String(payload['iss'] ?? '');
    if (!cfg.issuers.includes(iss)) throw new UnauthorizedException('Identity token issuer mismatch');

    const audClaim = payload['aud'];
    const aud = Array.isArray(audClaim) ? audClaim.map(String) : [String(audClaim ?? '')];
    if (!aud.some((a) => audiences.includes(a))) {
      throw new UnauthorizedException('Identity token audience mismatch');
    }

    const now = Math.floor(Date.now() / 1000);
    const exp = Number(payload['exp']);
    const iat = Number(payload['iat']);
    if (!Number.isFinite(exp) || exp + CLOCK_SKEW_SECONDS < now) {
      throw new UnauthorizedException('Identity token expired');
    }
    if (Number.isFinite(iat) && iat - CLOCK_SKEW_SECONDS > now) {
      throw new UnauthorizedException('Identity token not yet valid');
    }

    const sub = String(payload['sub'] ?? '');
    const email = String(payload['email'] ?? '').toLowerCase().trim();
    if (!sub || !email) throw new UnauthorizedException('Identity token is missing identity claims');

    const emailVerifiedRaw = payload['email_verified'];
    const emailVerified = emailVerifiedRaw === true || emailVerifiedRaw === 'true';
    // Google may issue tokens for unverified addresses; linking one to an
    // existing account by email would be an account takeover vector.
    if (provider === 'google' && !emailVerified) {
      throw new UnauthorizedException('Google account email is not verified');
    }

    const displayName =
      (typeof payload['name'] === 'string' && payload['name']) ||
      hints.fullName?.trim() ||
      undefined;

    return {
      provider,
      providerUserId: sub,
      email,
      emailVerified: provider === 'apple' ? emailVerified || true : emailVerified,
      displayName,
      avatarUrl: typeof payload['picture'] === 'string' ? payload['picture'] : undefined,
      raw: { iss, aud, exp, iat },
    };
  }
}
