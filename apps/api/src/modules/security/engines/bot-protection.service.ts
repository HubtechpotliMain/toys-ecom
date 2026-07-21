import { Injectable } from '@nestjs/common';
import { SecurityRepository } from '../security.repository';
import { PermissionPolicyService } from './permission-policy.service';
import { SecurityAuditGatewayService } from './security-audit-gateway.service';
import { CaptchaProviderService } from './captcha-provider.service';

/**
 * Bot protection — policy-driven CAPTCHA thresholds + IP reputation + provider verify.
 */
@Injectable()
export class BotProtectionService {
  constructor(
    private readonly policies: PermissionPolicyService,
    private readonly repo: SecurityRepository,
    private readonly audit: SecurityAuditGatewayService,
    private readonly captcha: CaptchaProviderService,
  ) {}

  async shouldChallenge(
    surface: 'login' | 'registration' | 'checkout' | 'search' | 'api',
    ctx: { failureCount?: number; ipAddress?: string },
  ) {
    const policy = await this.policies.getPolicyConfig('bot-protection', {
      loginCaptchaAfterFailures: 3,
      registrationCaptcha: true,
      searchRateLimit: 60,
      checkoutCaptcha: false,
      captchaProvider: 'hook',
    });
    const publicCfg = this.captcha.getPublicConfig();

    if (ctx.ipAddress) {
      const [rep] = await this.repo.getIpReputation(ctx.ipAddress);
      if (rep?.blocked) {
        await this.audit.record({
          eventType: 'bot_challenge',
          severity: 'high',
          ipAddress: ctx.ipAddress,
          payload: { surface, reason: 'ip_blocked' },
        });
        return {
          challenge: true,
          block: true,
          provider: publicCfg.provider,
          siteKey: publicCfg.siteKey,
        };
      }
    }

    let challenge = false;
    if (surface === 'login') {
      challenge = (ctx.failureCount ?? 0) >= policy.loginCaptchaAfterFailures;
    } else if (surface === 'registration') {
      challenge = Boolean(policy.registrationCaptcha);
    } else if (surface === 'checkout') {
      challenge = Boolean(policy.checkoutCaptcha);
    }

    if (challenge) {
      await this.audit.record({
        eventType: 'bot_challenge',
        severity: 'low',
        ipAddress: ctx.ipAddress,
        payload: { surface, failureCount: ctx.failureCount },
      });
    }

    return {
      challenge,
      block: false,
      provider: publicCfg.provider !== 'stub' ? publicCfg.provider : policy.captchaProvider,
      siteKey: publicCfg.siteKey,
      searchRateLimit: policy.searchRateLimit,
    };
  }

  async verifyCaptcha(token: string | undefined, ip?: string) {
    return this.captcha.verify(token, ip);
  }

  async recordBadIp(ip: string, reason: string, delta = 15) {
    return this.repo.upsertIpReputation(ip, delta, reason);
  }
}
