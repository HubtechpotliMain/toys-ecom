import { Injectable } from '@nestjs/common';
import { PERMISSION_CATALOG } from '../security.constants';
import { SecurityRepository } from '../security.repository';

/**
 * Permission Policy Engine — catalogs and validates permissions.
 * Does NOT replace PermissionsGuard; business modules use @RequirePermissions.
 * This service is the centralized policy surface for the Security Platform.
 */
@Injectable()
export class PermissionPolicyService {
  constructor(private readonly repo: SecurityRepository) {}

  catalog() {
    return {
      permissions: PERMISSION_CATALOG,
      note: 'Runtime enforcement uses RBAC PermissionsGuard; catalog is the Security Platform policy reference.',
    };
  }

  async listPolicies() {
    return this.repo.listPolicies();
  }

  async getPolicy(slug: string) {
    const [row] = await this.repo.getPolicyBySlug(slug);
    return row ?? null;
  }

  async updatePolicy(
    slug: string,
    config: Record<string, unknown>,
    isActive?: boolean,
  ) {
    const [row] = await this.repo.updatePolicy(slug, config, isActive);
    return row ?? null;
  }

  async getPolicyConfig<T extends Record<string, unknown>>(
    slug: string,
    fallback: T,
  ): Promise<T> {
    try {
      const policy = await this.getPolicy(slug);
      if (!policy?.isActive) return fallback;
      return { ...fallback, ...(policy.config as T) };
    } catch {
      // security_policies may be missing until migrations run — use safe defaults.
      return fallback;
    }
  }
}
