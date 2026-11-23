import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { OauthEngineService } from '../src/modules/security/engines/oauth-engine.service';

/**
 * The OAuth callback used to accept a client-supplied `profile` (email +
 * provider user id) without any code exchange whenever that provider had no
 * credentials configured. Anyone could post a victim's email and receive a
 * session for the victim's account. These tests pin the fix: outside the test
 * environment a profile without a code is always refused, and nothing reaches
 * the account-linking step.
 */
const victim = { providerUserId: 'attacker-chosen', email: 'customer@example.com' };

function makeService(nodeEnv: string, configured: boolean) {
  const creds = configured ? { clientId: 'id', clientSecret: 'secret' } : {};
  const config = {
    nodeEnv,
    oauth: { redirectBaseUrl: 'https://api.example.com', google: creds, apple: {}, facebook: {}, github: creds },
  };
  const select = vi.fn(() => {
    throw new Error('account linking must not be reached');
  });
  const svc = new OauthEngineService(
    { db: { select } } as never,
    config as never,
    {} as never,
    { findUserByEmail: vi.fn() } as never,
    { record: vi.fn() } as never,
  );
  return { svc, select };
}

describe('OAuth callback: client-supplied profile', () => {
  for (const nodeEnv of ['production', 'development']) {
    it(`rejects a profile without a code in ${nodeEnv} when the provider is not configured`, async () => {
      const { svc, select } = makeService(nodeEnv, false);
      await expect(svc.completeOAuth('apple', { profile: victim })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(select).not.toHaveBeenCalled();
    });

    it(`rejects a profile without a code in ${nodeEnv} when the provider is configured`, async () => {
      const { svc, select } = makeService(nodeEnv, true);
      await expect(svc.completeOAuth('google', { profile: victim })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(select).not.toHaveBeenCalled();
    });
  }

  it('rejects a profile in the test environment when the provider has real credentials', async () => {
    const { svc, select } = makeService('test', true);
    await expect(svc.completeOAuth('google', { profile: victim })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(select).not.toHaveBeenCalled();
  });

  it('rejects a request with neither code nor profile', async () => {
    const { svc } = makeService('production', true);
    await expect(svc.completeOAuth('google', {})).rejects.toBeInstanceOf(BadRequestException);
  });
});
