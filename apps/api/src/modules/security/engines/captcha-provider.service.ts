import { Injectable, Logger } from '@nestjs/common';
import { AppConfigService } from '../../../config/config.service';

export type CaptchaSurface = 'login' | 'registration' | 'checkout' | 'search' | 'api';

/**
 * Pluggable CAPTCHA provider — Turnstile / reCAPTCHA / hCaptcha / stub.
 */
@Injectable()
export class CaptchaProviderService {
  private readonly logger = new Logger(CaptchaProviderService.name);

  constructor(private readonly config: AppConfigService) {}

  getPublicConfig() {
    const { provider, siteKey } = this.config.captcha;
    return { provider, siteKey: siteKey ?? null, enabled: provider !== 'stub' };
  }

  async verify(token: string | undefined, remoteIp?: string): Promise<{
    ok: boolean;
    provider: string;
    score?: number;
    reason?: string;
  }> {
    const { provider, secretKey } = this.config.captcha;
    if (provider === 'stub') {
      return { ok: true, provider: 'stub', reason: 'stub_always_pass' };
    }
    if (!token) return { ok: false, provider, reason: 'missing_token' };
    if (!secretKey) {
      this.logger.warn(`CAPTCHA provider ${provider} missing secret — failing closed`);
      return { ok: false, provider, reason: 'misconfigured' };
    }

    try {
      if (provider === 'turnstile') {
        const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            secret: secretKey,
            response: token,
            ...(remoteIp ? { remoteip: remoteIp } : {}),
          }),
        });
        const data = (await res.json()) as { success: boolean };
        return { ok: Boolean(data.success), provider };
      }

      if (provider === 'recaptcha') {
        const res = await fetch('https://www.google.com/recaptcha/api/siteverify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            secret: secretKey,
            response: token,
            ...(remoteIp ? { remoteip: remoteIp } : {}),
          }),
        });
        const data = (await res.json()) as { success: boolean; score?: number };
        const score = data.score;
        const ok = Boolean(data.success) && (score === undefined || score >= 0.5);
        return { ok, provider, score };
      }

      if (provider === 'hcaptcha') {
        const res = await fetch('https://hcaptcha.com/siteverify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            secret: secretKey,
            response: token,
            ...(remoteIp ? { remoteip: remoteIp } : {}),
          }),
        });
        const data = (await res.json()) as { success: boolean };
        return { ok: Boolean(data.success), provider };
      }
    } catch (err) {
      this.logger.warn(`CAPTCHA verify failed: ${(err as Error).message}`);
      return { ok: false, provider, reason: 'provider_error' };
    }

    return { ok: false, provider, reason: 'unknown_provider' };
  }
}
