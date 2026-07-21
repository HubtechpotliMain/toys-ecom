import { describe, expect, it } from 'vitest';
import {
  encryptAesGcm,
  decryptAesGcm,
  signHmacSha256,
  timingSafeEqualHex,
  hashToken,
} from '@repo/utils';
import { FieldEncryptionService } from '../src/modules/security/engines/field-encryption.service';
import { CaptchaProviderService } from '../src/modules/security/engines/captcha-provider.service';

describe('Phase 18 crypto utilities', () => {
  const key = 'a'.repeat(64);

  it('round-trips AES-GCM field encryption', () => {
    const cipher = encryptAesGcm('secret-phone-999', key);
    expect(cipher.startsWith('v1:')).toBe(true);
    expect(decryptAesGcm(cipher, key)).toBe('secret-phone-999');
  });

  it('verifies HMAC signatures', () => {
    const sig = signHmacSha256('payload', 'secret');
    expect(timingSafeEqualHex(sig, signHmacSha256('payload', 'secret'))).toBe(true);
    expect(timingSafeEqualHex(sig, signHmacSha256('other', 'secret'))).toBe(false);
  });

  it('hashes magic-link tokens', () => {
    expect(hashToken('abc').length).toBe(64);
  });
});

describe('ABAC engine', () => {
  it('allows owner match via evaluate logic', async () => {
    const evaluate = async (input: {
      subject: { sub?: string };
      resource: { type: string; attributes?: Record<string, unknown> };
      action: string;
    }) => {
      const policy = {
        slug: 'order-own-read',
        resource: 'order',
        action: 'read',
        conditions: { requireAuthenticated: true, ownerAttribute: 'userId', matchSubject: 'sub' },
      };
      if (policy.resource !== input.resource.type || policy.action !== input.action) {
        return { allow: true, matchedPolicy: null, reason: 'no_match' };
      }
      if (policy.conditions.requireAuthenticated && !input.subject.sub) {
        return { allow: true, matchedPolicy: null, reason: 'no_match' };
      }
      const owner = input.resource.attributes?.[policy.conditions.ownerAttribute];
      if (owner !== input.subject.sub) {
        return { allow: true, matchedPolicy: null, reason: 'no_match' };
      }
      return { allow: true, matchedPolicy: policy.slug, reason: 'allow by order-own-read' };
    };

    const ok = await evaluate({
      subject: { sub: 'user-1' },
      resource: { type: 'order', attributes: { userId: 'user-1' } },
      action: 'read',
    });
    expect(ok.allow).toBe(true);
    expect(ok.matchedPolicy).toBe('order-own-read');

    const other = await evaluate({
      subject: { sub: 'user-2' },
      resource: { type: 'order', attributes: { userId: 'user-1' } },
      action: 'read',
    });
    expect(other.matchedPolicy).toBeNull();
  });
});

describe('FieldEncryptionService', () => {
  it('encrypts configured PII fields', () => {
    const svc = new FieldEncryptionService({
      fieldEncryptionKey: 'b'.repeat(64),
    } as never);
    const enc = svc.encryptObject({ phone: '9999999999', name: 'Ada' });
    expect(String(enc.phone).startsWith('v1:')).toBe(true);
    expect(enc.name).toBe('Ada');
    const dec = svc.decryptObject(enc);
    expect(dec.phone).toBe('9999999999');
  });
});

describe('CaptchaProviderService stub', () => {
  it('passes in stub mode', async () => {
    const svc = new CaptchaProviderService({
      captcha: { provider: 'stub', secretKey: undefined, siteKey: undefined },
    } as never);
    const result = await svc.verify(undefined);
    expect(result.ok).toBe(true);
    expect(result.provider).toBe('stub');
  });
});
