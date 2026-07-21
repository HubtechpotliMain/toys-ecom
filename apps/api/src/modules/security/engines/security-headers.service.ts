import { Injectable } from '@nestjs/common';
import { PermissionPolicyService } from './permission-policy.service';

@Injectable()
export class SecurityHeadersService {
  constructor(private readonly policies: PermissionPolicyService) {}

  async resolveHeaders(): Promise<Record<string, string>> {
    const policy = await this.policies.getPolicyConfig('security-headers', {
      frameAncestors: 'none',
      referrerPolicy: 'strict-origin-when-cross-origin',
      permissionsPolicy: 'camera=(), microphone=(), geolocation=()',
      contentSecurityPolicy: null as string | null,
    });

    const headers: Record<string, string> = {
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': policy.frameAncestors === 'none' ? 'DENY' : 'SAMEORIGIN',
      'Referrer-Policy': policy.referrerPolicy,
      'Permissions-Policy': policy.permissionsPolicy,
      'X-XSS-Protection': '0',
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Resource-Policy': 'same-site',
    };

    if (policy.contentSecurityPolicy) {
      headers['Content-Security-Policy'] = policy.contentSecurityPolicy;
    }

    return headers;
  }
}
