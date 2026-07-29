import { describe, it, expect } from 'vitest';
import { permissionSatisfied } from '../src/common/rbac/permission-aliases';

describe('permission aliases', () => {
  it('accepts legacy products.read for catalog:read', () => {
    expect(permissionSatisfied(['products.read'], 'catalog:read')).toBe(true);
  });

  it('accepts catalog:read directly', () => {
    expect(permissionSatisfied(['catalog:read'], 'catalog:read')).toBe(true);
  });

  it('rejects unrelated permissions', () => {
    expect(permissionSatisfied(['orders:read'], 'catalog:write')).toBe(false);
  });
});
