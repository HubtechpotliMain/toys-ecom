import { describe, expect, it, vi } from 'vitest';
import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PermissionsGuard } from '../src/common/guards/permissions.guard';
import { SeoController } from '../src/modules/seo/seo.controller';
import { IS_ADMIN_KEY, PERMISSIONS_KEY } from '../src/common/decorators';

/**
 * Runs the REAL PermissionsGuard against the REAL decorators on the new route.
 * (Not a full HTTP boot: that needs Postgres and Redis. The guard and the
 * metadata are the production objects; only RbacService is stubbed.)
 */
const handler = SeoController.prototype.controlCenterOverview;

function ctx(user: unknown): ExecutionContext {
  return {
    getHandler: () => handler,
    getClass: () => SeoController,
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

function guardWith(rbac: { isSuperAdmin: boolean; has: boolean }) {
  const service = {
    isSuperAdmin: vi.fn(async () => rbac.isSuperAdmin),
    adminHasPermissions: vi.fn(async () => rbac.has),
  };
  return { guard: new PermissionsGuard(new Reflector(), service as never), service };
}

describe('GET admin/seo/control-center authorization', () => {
  it('is declared admin-only and requires seo:read', () => {
    expect(Reflect.getMetadata(PERMISSIONS_KEY, handler)).toEqual(['seo:read']);
    expect(Reflect.getMetadata(IS_ADMIN_KEY, handler)).toBe(true);
  });

  it('denies a customer token', async () => {
    const { guard } = guardWith({ isSuperAdmin: false, has: true });
    await expect(guard.canActivate(ctx({ type: 'customer', sub: 'c1' }))).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('denies an unauthenticated request', async () => {
    const { guard } = guardWith({ isSuperAdmin: false, has: true });
    await expect(guard.canActivate(ctx(undefined))).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('denies an admin without seo:read', async () => {
    const { guard, service } = guardWith({ isSuperAdmin: false, has: false });
    await expect(guard.canActivate(ctx({ type: 'admin', sub: 'a1' }))).rejects.toBeInstanceOf(ForbiddenException);
    expect(service.adminHasPermissions).toHaveBeenCalledWith('a1', ['seo:read'], expect.any(Function));
  });

  it('allows an admin holding seo:read', async () => {
    const { guard } = guardWith({ isSuperAdmin: false, has: true });
    await expect(guard.canActivate(ctx({ type: 'admin', sub: 'a1' }))).resolves.toBe(true);
  });
});
