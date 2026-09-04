import { describe, expect, it } from 'vitest';
import { MetadataScanner } from '@nestjs/core';
import { PlmController } from '../src/modules/plm/plm.controller';
import { CatalogController } from '../src/modules/catalog/catalog.controller';
import { PermissionRegistryService } from '../src/modules/rbac/permission-registry.service';
import { permissionSatisfied } from '../src/common/rbac/permission-aliases';

/**
 * The registry against the real production controllers, not stand-ins.
 *
 * This is the test that would have caught the Products lockout. The admin app's
 * Products page calls `GET /admin/plm/products/search`; that route requires
 * `plm:read`; the `admin` role was seeded `catalog:read` and the two are not
 * aliases — so the page 403'd with nothing anywhere connecting those three
 * facts. Everything below is read from the actual decorators, so it cannot
 * agree with a comment and disagree with the deployed code.
 *
 * The controllers are never constructed. The registry reads metadata off the
 * prototype and calls nothing, so a prototype-only instance exercises the real
 * scanning path without standing up the module's dependency graph.
 */

function scanReal(...controllers: Array<new (...args: never[]) => object>) {
  const discovery = {
    getControllers: () =>
      controllers.map((ctor) => ({ instance: Object.create(ctor.prototype) as object })),
  } as never;
  const registry = new PermissionRegistryService(discovery, new MetadataScanner());
  registry.onModuleInit();
  return registry;
}

describe('permission registry over the real product controllers', () => {
  it('reports plm:read as the permission the Products page needs', () => {
    const registry = scanReal(PlmController);
    const plmRead = registry.getPermissions().find((p) => p.name === 'plm:read');

    expect(plmRead).toBeDefined();
    expect(plmRead?.routes.map((r) => r.handler)).toContain('PlmController.search');
  });

  it('confirms catalog:read does not satisfy plm:read', () => {
    // The precise reason the seeded `admin` role was denied. If someone ever
    // adds an alias group bridging these, this test says so out loud rather
    // than letting a namespace that also carries approve/publish/override
    // quietly widen through a read alias.
    expect(permissionSatisfied(['catalog:read'], 'plm:read')).toBe(false);
    expect(permissionSatisfied(['plm:read'], 'plm:read')).toBe(true);
  });

  it('keeps the catalog and PLM product routes on separate permissions', () => {
    const registry = scanReal(PlmController, CatalogController);
    const names = new Set(registry.getPermissionNames());

    // Both exist and are distinct: two different screens, two different grants.
    expect(names.has('plm:read')).toBe(true);
    expect(names.has('catalog:read')).toBe(true);

    const catalogRead = registry.getPermissions().find((p) => p.name === 'catalog:read');
    expect(catalogRead?.routes.map((r) => r.handler)).toContain(
      'CatalogController.adminListProducts',
    );
  });

  it('keeps the read grant clear of every PLM write capability', () => {
    // What makes granting `plm:read` to the operations admin a safe, narrow
    // fix: no route it unlocks writes, and holding it satisfies none of the
    // write-class slugs.
    const registry = scanReal(PlmController);
    const plmRead = registry.getPermissions().find((p) => p.name === 'plm:read');

    for (const write of ['plm:write', 'plm:approve', 'plm:publish', 'plm:bulk', 'plm:override']) {
      expect(permissionSatisfied(['plm:read'], write)).toBe(false);
      // And no route mixes read with a write requirement, which would make the
      // read grant a prerequisite for a mutation.
      expect(plmRead?.routes.some((r) => r.requires.includes(write))).toBe(false);
    }
  });

  it('records the full AND requirement of a composite route', () => {
    // `plm:read` + `analytics:read` needs both. This is the drift that hides
    // best: navigation shows the page on one of them and the route demands
    // two, so the link works for people who cannot use it. Recording every
    // slug a route requires is what lets the matrix surface that.
    const registry = scanReal(PlmController);
    const plmRead = registry.getPermissions().find((p) => p.name === 'plm:read');
    const composite = plmRead?.routes.find(
      (r) => r.handler === 'PlmController.analyticsDashboard',
    );
    expect(composite?.requires).toEqual(['plm:read', 'analytics:read']);
  });
});
