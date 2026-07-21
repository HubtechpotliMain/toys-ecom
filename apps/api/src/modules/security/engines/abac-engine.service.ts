import { Injectable, Inject } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import { createDatabase, abacPolicies } from '@repo/database';
import { DRIZZLE } from '../../../common/constants';

export interface AbacSubject {
  sub?: string;
  roles?: string[];
  permissions?: string[];
  attributes?: Record<string, unknown>;
}

export interface AbacResource {
  type: string;
  id?: string;
  attributes?: Record<string, unknown>;
}

/**
 * Attribute-Based Access Control engine (foundation).
 * Evaluates DB policies in priority order. Deny wins over allow on first match.
 * Complements RBAC PermissionsGuard — does not replace it.
 */
@Injectable()
export class AbacEngineService {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}

  private get db() {
    return this.drizzle.db;
  }

  listPolicies() {
    return this.db.select().from(abacPolicies).orderBy(asc(abacPolicies.priority));
  }

  async upsertPolicy(data: {
    slug: string;
    name: string;
    resource: string;
    action: string;
    effect?: 'allow' | 'deny';
    conditions?: Record<string, unknown>;
    priority?: number;
    isActive?: boolean;
  }) {
    const existing = await this.db
      .select()
      .from(abacPolicies)
      .where(eq(abacPolicies.slug, data.slug))
      .limit(1);
    if (existing[0]) {
      return this.db
        .update(abacPolicies)
        .set({
          name: data.name,
          resource: data.resource,
          action: data.action,
          effect: data.effect ?? existing[0].effect,
          conditions: data.conditions ?? existing[0].conditions,
          priority: data.priority ?? existing[0].priority,
          isActive: data.isActive ?? existing[0].isActive,
          updatedAt: new Date(),
        })
        .where(eq(abacPolicies.slug, data.slug))
        .returning();
    }
    return this.db
      .insert(abacPolicies)
      .values({
        slug: data.slug,
        name: data.name,
        resource: data.resource,
        action: data.action,
        effect: data.effect ?? 'allow',
        conditions: data.conditions ?? {},
        priority: data.priority ?? 100,
        isActive: data.isActive ?? true,
      })
      .returning();
  }

  async evaluate(input: {
    subject: AbacSubject;
    resource: AbacResource;
    action: string;
  }): Promise<{ allow: boolean; matchedPolicy: string | null; reason: string }> {
    const policies = await this.db
      .select()
      .from(abacPolicies)
      .where(eq(abacPolicies.isActive, true))
      .orderBy(asc(abacPolicies.priority));

    for (const policy of policies) {
      if (policy.resource !== '*' && policy.resource !== input.resource.type) continue;
      if (policy.action !== '*' && policy.action !== input.action) continue;
      if (!this.matchesConditions(policy.conditions as Record<string, unknown>, input)) continue;

      const allow = policy.effect === 'allow';
      return {
        allow,
        matchedPolicy: policy.slug,
        reason: `${policy.effect} by ${policy.slug}`,
      };
    }

    return { allow: true, matchedPolicy: null, reason: 'no_abac_match_default_allow' };
  }

  private matchesConditions(
    conditions: Record<string, unknown>,
    input: { subject: AbacSubject; resource: AbacResource; action: string },
  ): boolean {
    if (conditions.requireAuthenticated && !input.subject.sub) return false;

    const ownerAttr = conditions.ownerAttribute as string | undefined;
    const matchSubject = conditions.matchSubject as string | undefined;
    if (ownerAttr && matchSubject) {
      const resourceOwner = input.resource.attributes?.[ownerAttr];
      const subjectVal =
        matchSubject === 'sub'
          ? input.subject.sub
          : input.subject.attributes?.[matchSubject];
      if (resourceOwner !== subjectVal) return false;
    }

    const unlessRoles = conditions.unlessRoles as string[] | undefined;
    if (unlessRoles?.length) {
      const roles = input.subject.roles ?? [];
      if (unlessRoles.some((r) => roles.includes(r))) return false;
    }

    const unlessPermissions = conditions.unlessPermissions as string[] | undefined;
    if (unlessPermissions?.length) {
      const perms = input.subject.permissions ?? [];
      if (unlessPermissions.some((p) => perms.includes(p))) return false;
    }

    const requirePermissions = conditions.requirePermissions as string[] | undefined;
    if (requirePermissions?.length) {
      const perms = input.subject.permissions ?? [];
      if (!requirePermissions.every((p) => perms.includes(p))) return false;
    }

    return true;
  }
}
