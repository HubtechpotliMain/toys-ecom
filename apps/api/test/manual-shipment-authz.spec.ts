import { describe, expect, it, vi } from 'vitest';
import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PermissionsGuard } from '../src/common/guards/permissions.guard';
import { IS_ADMIN_KEY, PERMISSIONS_KEY } from '../src/common/decorators';
import { permissionSatisfied } from '../src/common/rbac/permission-aliases';
import { ManualShipmentController } from '../src/modules/shipping/manual/manual-shipment.controller';
import { adminTransitionBlocker } from '../src/modules/orders/fulfillment/order-fulfillment-policy';
import { canTransitionStatus } from '../src/modules/orders/order-engine/order-lifecycle';
import { ADMIN_LIMITED_PERMISSIONS, PRODUCT_MANAGER_PERMISSIONS, REVIEWER_PERMISSIONS } from '../../../database/src/seeds/01-auth';

/**
 * Every manual-shipment endpoint, read from the real decorators, asked of the
 * real PermissionsGuard for each role. Hiding the UI proves nothing; these are
 * the direct-API attempts it is supposed to make pointless.
 */
const ROLES: Record<string, string[]> = {
  admin: ADMIN_LIMITED_PERMISSIONS,
  product_manager: PRODUCT_MANAGER_PERMISSIONS,
  reviewer: REVIEWER_PERMISSIONS,
};

const proto = ManualShipmentController.prototype as unknown as Record<string, (...a: unknown[]) => unknown>;
const HANDLERS = Object.getOwnPropertyNames(ManualShipmentController.prototype).filter(
  (name) => name !== 'constructor' && Reflect.getMetadata(PERMISSIONS_KEY, proto[name]!) !== undefined,
);

async function allowed(role: string, handlerName: string, userType = 'admin') {
  const handler = proto[handlerName]!;
  const reflector = new Reflector();
  const rbac = {
    isSuperAdmin: vi.fn(async () => role === 'super_admin'),
    adminHasPermissions: vi.fn(async (_id: string, req: string[], satisfies = permissionSatisfied) =>
      role === 'super_admin' ? true : req.every((p) => satisfies(ROLES[role] ?? [], p)),
    ),
  };
  const ctx = {
    getHandler: () => handler,
    getClass: () => ManualShipmentController,
    switchToHttp: () => ({ getRequest: () => ({ user: { sub: `u-${role}`, type: userType, role } }) }),
  } as never;
  try {
    return await new PermissionsGuard(reflector, rbac as never).canActivate(ctx);
  } catch (err) {
    if (err instanceof ForbiddenException || err instanceof UnauthorizedException) return false;
    throw err;
  }
}

describe('manual shipment endpoints — authorization per role', () => {
  it('declares a permission on every endpoint and marks the controller admin-only', () => {
    expect(HANDLERS.sort()).toEqual(['book', 'cancel', 'correct', 'edit', 'get', 'listPartners', 'record', 'replacePartners', 'undo']);
    expect(Reflect.getMetadata(IS_ADMIN_KEY, ManualShipmentController)).toBe(true);
  });

  for (const handler of ['get', 'book', 'edit', 'record', 'cancel', 'undo', 'listPartners', 'replacePartners']) {
    it(`${handler}: admin and super_admin allowed; product_manager, reviewer and customers refused`, async () => {
      expect(Reflect.getMetadata(PERMISSIONS_KEY, proto[handler]!)).toEqual(['orders:manual_ship']);
      expect(await allowed('super_admin', handler)).toBe(true);
      expect(await allowed('admin', handler)).toBe(true);
      expect(await allowed('product_manager', handler)).toBe(false);
      expect(await allowed('reviewer', handler)).toBe(false);
      expect(await allowed('customer', handler, 'customer')).toBe(false);
    });
  }

  it('corrections: super_admin only', async () => {
    expect(Reflect.getMetadata(PERMISSIONS_KEY, proto.correct!)).toEqual(['orders:shipment_correct']);
    expect(await allowed('super_admin', 'correct')).toBe(true);
    for (const role of ['admin', 'product_manager', 'reviewer']) expect(await allowed(role, 'correct')).toBe(false);
    expect(await allowed('customer', 'correct', 'customer')).toBe(false);
  });
});

describe('the generic status endpoint stays narrow', () => {
  const settled = { verifiedCapture: true, codConfirmed: false };
  const order = { status: 'ready_to_ship', paymentStatus: 'captured', paymentMethod: 'online' };
  it('still refuses ready_to_ship → packed (that back-edge exists only for "booking cancelled")', () => {
    expect(adminTransitionBlocker(order, settled, 'packed', canTransitionStatus)).toMatchObject({ code: 'TRANSITION_NOT_MANUAL' });
  });
  it('still refuses shipped and out_for_delivery by hand', () => {
    expect(adminTransitionBlocker(order, settled, 'shipped', canTransitionStatus)).toMatchObject({ code: 'TRANSITION_NOT_MANUAL' });
    expect(adminTransitionBlocker({ ...order, status: 'shipped' }, settled, 'out_for_delivery', canTransitionStatus)).toMatchObject({ code: 'TRANSITION_NOT_MANUAL' });
  });
  it('the lifecycle table itself has no ready_to_ship → packed edge', () => {
    expect(canTransitionStatus('ready_to_ship', 'packed')).toBe(false);
  });
});
