import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { RbacAdminService } from '../src/modules/rbac/rbac-admin.service';
import { AdminTotpService } from '../src/modules/admin-auth/admin-totp.service';
import { generateTotp, generateTotpSecret, normalizeRecoveryCode } from '@repo/utils';
import { compareSync } from 'bcryptjs';

// ─────────────────────────────────────────────────────────────────────────────
// Privilege escalation through RBAC
// ─────────────────────────────────────────────────────────────────────────────

class FakeRbacRepo {
  roles = [
    { id: 'role-super', name: 'super_admin', description: 'Full access' },
    { id: 'role-catalog', name: 'catalog_admin', description: 'Catalog' },
    { id: 'role-ops', name: 'operations_admin', description: 'Orders' },
  ];
  permissions = [
    { id: 'perm-payments', name: 'payments:write', module: 'payments' },
    { id: 'perm-catalog', name: 'catalog:write', module: 'catalog' },
    { id: 'perm-rbac', name: 'rbac:write', module: 'rbac' },
  ];
  admins = [
    { id: 'admin-super', roleId: 'role-super' },
    { id: 'admin-catalog', roleId: 'role-catalog' },
    { id: 'admin-ops', roleId: 'role-ops' },
  ];
  grants: { roleId: string; permissionId: string }[] = [];

  async findRoleById(id: string) {
    return this.roles.filter((r) => r.id === id).slice(0, 1);
  }
  async findPermissionById(id: string) {
    return this.permissions.filter((p) => p.id === id).slice(0, 1);
  }
  async findAdminRoleId(adminUserId: string) {
    return this.admins.filter((a) => a.id === adminUserId).map((a) => ({ roleId: a.roleId })).slice(0, 1);
  }
  async assignPermission(roleId: string, permissionId: string) {
    this.grants.push({ roleId, permissionId });
  }
  async removePermission(roleId: string, permissionId: string) {
    this.grants = this.grants.filter(
      (g) => !(g.roleId === roleId && g.permissionId === permissionId),
    );
  }
  async invalidateRoleAdmins(roleId: string) {
    return this.admins.filter((a) => a.roleId === roleId).map((a) => ({ id: a.id }));
  }
  async listRoles() {
    return this.roles;
  }
  async listPermissions() {
    return this.permissions;
  }
  async findRolePermissions() {
    return [];
  }
  async listAdmins() {
    return this.admins;
  }
  async createRole(data: { name: string; description?: string }) {
    const role = { id: `role-${this.roles.length + 1}`, ...data, description: data.description ?? '' };
    this.roles.push(role);
    return [role];
  }
  async updateRole(id: string, data: Record<string, unknown>) {
    const role = this.roles.find((r) => r.id === id);
    if (!role) return [];
    Object.assign(role, data);
    return [role];
  }
  async deleteRole(id: string) {
    this.roles = this.roles.filter((r) => r.id !== id);
  }
  async createPermission(data: { name: string; module: string; description?: string }) {
    const perm = { id: `perm-${this.permissions.length + 1}`, ...data };
    this.permissions.push(perm);
    return [perm];
  }
  async deletePermission(id: string) {
    this.permissions = this.permissions.filter((p) => p.id !== id);
  }
}

const fakeRbacService = { invalidateAdminPermissions: vi.fn().mockResolvedValue(undefined) };

function makeAudit() {
  return {
    entries: [] as { action: string; actor?: string }[],
    async record(actor: { adminUserId?: string }, entry: { action: string }) {
      this.entries.push({ action: entry.action, actor: actor.adminUserId });
      return [];
    },
    async recordChange(actor: { adminUserId?: string }, entry: { action: string }) {
      this.entries.push({ action: entry.action, actor: actor.adminUserId });
      return [];
    },
    recordSafe() {},
  };
}

describe('RBAC privilege escalation', () => {
  let repo: FakeRbacRepo;
  let audit: ReturnType<typeof makeAudit>;
  let service: RbacAdminService;

  beforeEach(() => {
    repo = new FakeRbacRepo();
    audit = makeAudit();
    fakeRbacService.invalidateAdminPermissions.mockClear();
    service = new RbacAdminService(repo as never, fakeRbacService as never, audit as never);
  });

  it('refuses to grant a permission to the caller own role', async () => {
    // The original vulnerability: `rbac:write` let a holder attach
    // `payments:write` to their own role and pay themselves.
    await expect(
      service.assignPermission('role-catalog', 'perm-payments', {
        id: 'admin-catalog',
        role: 'catalog_admin',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(repo.grants).toHaveLength(0);
  });

  it('refuses even when the caller is a Super Admin', async () => {
    // Super Admin is not exempt: editing your own role's grants is always a
    // two-person operation.
    await expect(
      service.assignPermission('role-super', 'perm-payments', {
        id: 'admin-super',
        role: 'super_admin',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('refuses to revoke a permission from the caller own role', async () => {
    await expect(
      service.removePermission('role-catalog', 'perm-catalog', {
        id: 'admin-catalog',
        role: 'catalog_admin',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows granting to a DIFFERENT role', async () => {
    await service.assignPermission('role-ops', 'perm-catalog', {
      id: 'admin-catalog',
      role: 'catalog_admin',
    });
    expect(repo.grants).toEqual([{ roleId: 'role-ops', permissionId: 'perm-catalog' }]);
  });

  it('invalidates the permission cache of every affected admin', async () => {
    await service.assignPermission('role-ops', 'perm-catalog', {
      id: 'admin-catalog',
      role: 'catalog_admin',
    });
    expect(fakeRbacService.invalidateAdminPermissions).toHaveBeenCalledWith('admin-ops');
  });

  it('refuses to delete the super_admin role', async () => {
    await expect(
      service.deleteRole('role-super', { id: 'admin-catalog', role: 'catalog_admin' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('refuses to delete the caller own role', async () => {
    await expect(
      service.deleteRole('role-catalog', { id: 'admin-catalog', role: 'catalog_admin' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects an unknown permission id rather than creating a dangling grant', async () => {
    await expect(
      service.assignPermission('role-ops', 'perm-nope', { id: 'admin-catalog' }),
    ).rejects.toThrow(/Permission not found/);
  });

  it('audits every grant and revoke', async () => {
    await service.assignPermission('role-ops', 'perm-catalog', { id: 'admin-catalog' });
    await service.removePermission('role-ops', 'perm-catalog', { id: 'admin-catalog' });

    expect(audit.entries.map((e) => e.action)).toEqual([
      'ROLE_PERMISSION_GRANTED',
      'ROLE_PERMISSION_REVOKED',
    ]);
    expect(audit.entries.every((e) => e.actor === 'admin-catalog')).toBe(true);
  });

  it('refuses to delete a role that still has administrators assigned', async () => {
    await expect(
      service.deleteRole('role-ops', { id: 'admin-super', role: 'super_admin' }),
    ).rejects.toThrow(/Cannot delete role with assigned admins/);
  });

  it('audits role creation, update and deletion', async () => {
    const created = await service.createRole('seo_admin', 'SEO only', { id: 'admin-super' });
    await service.updateRole('role-ops', { description: 'Order operations' }, { id: 'admin-super' });
    // Deletable because nobody holds it yet.
    await service.deleteRole(created!.id, { id: 'admin-super', role: 'super_admin' });

    expect(audit.entries.map((e) => e.action)).toEqual([
      'ROLE_CREATED',
      'ROLE_UPDATED',
      'ROLE_DELETED',
    ]);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// TOTP and recovery codes
// ─────────────────────────────────────────────────────────────────────────────

class FakeSecurityRepo {
  codes: { id: string; adminUserId: string; codeHash: string; usedAt: Date | null }[] = [];
  private seq = 0;

  async insertRecoveryCodes(rows: { adminUserId: string; codeHash: string }[]) {
    for (const row of rows) {
      this.codes.push({ id: `code-${++this.seq}`, ...row, usedAt: null });
    }
    return this.codes;
  }
  async listUnusedRecoveryCodes(adminUserId: string) {
    return this.codes.filter((c) => c.adminUserId === adminUserId && !c.usedAt);
  }
  async countUnusedRecoveryCodes(adminUserId: string) {
    return (await this.listUnusedRecoveryCodes(adminUserId)).length;
  }
  async consumeRecoveryCode(id: string) {
    const code = this.codes.find((c) => c.id === id && !c.usedAt);
    if (!code) return null;
    code.usedAt = new Date();
    return code;
  }
  async deleteRecoveryCodes(adminUserId: string) {
    this.codes = this.codes.filter((c) => c.adminUserId !== adminUserId);
  }
}

const fakeConfig = {
  // 64 hex chars — the shape `encryptAesGcm` expects.
  adminEncryptionKey: 'a'.repeat(64),
};

describe('AdminTotpService', () => {
  let securityRepo: FakeSecurityRepo;
  let service: AdminTotpService;

  beforeEach(() => {
    securityRepo = new FakeSecurityRepo();
    service = new AdminTotpService(fakeConfig as never, securityRepo as never);
  });

  describe('enrolment', () => {
    it('produces a scannable otpauth URI and an encrypted secret', () => {
      const enrolment = service.createEnrolment('ops@khilonajunction.com');
      expect(enrolment.uri).toContain('otpauth://totp/');
      expect(enrolment.uri).toContain(`secret=${enrolment.secret}`);
      // The stored form is ciphertext, not the secret.
      expect(enrolment.encryptedSecret).toMatch(/^v1:/);
      expect(enrolment.encryptedSecret).not.toContain(enrolment.secret);
    });

    it('generates a distinct secret every time', () => {
      const a = service.createEnrolment('a@b.c').secret;
      const b = service.createEnrolment('a@b.c').secret;
      expect(a).not.toBe(b);
    });
  });

  describe('code verification', () => {
    it('accepts a live code against the encrypted secret', () => {
      const enrolment = service.createEnrolment('ops@khilonajunction.com');
      const code = generateTotp(enrolment.secret);
      expect(service.verifyCode(enrolment.encryptedSecret, code)).toBe(true);
    });

    it('rejects a wrong code', () => {
      const enrolment = service.createEnrolment('ops@khilonajunction.com');
      const wrong = generateTotp(generateTotpSecret());
      expect(service.verifyCode(enrolment.encryptedSecret, wrong)).toBe(false);
    });

    it('rejects when no secret is enrolled', () => {
      expect(service.verifyCode(null, '123456')).toBe(false);
      expect(service.verifyCode(undefined, '123456')).toBe(false);
    });

    it('fails closed on unreadable ciphertext rather than throwing', () => {
      // Key rotation or a corrupted row must not 500 the login endpoint.
      expect(service.verifyCode('v1:not:valid:ciphertext', '123456')).toBe(false);
    });

    it('rejects a code from a secret encrypted under a different key', () => {
      const other = new AdminTotpService(
        { adminEncryptionKey: 'b'.repeat(64) } as never,
        securityRepo as never,
      );
      const enrolment = other.createEnrolment('ops@khilonajunction.com');
      const code = generateTotp(enrolment.secret);
      expect(service.verifyCode(enrolment.encryptedSecret, code)).toBe(false);
    });
  });

  describe('recovery codes', () => {
    it('issues codes and stores only hashes', async () => {
      const codes = await service.issueRecoveryCodes('admin-1');
      expect(codes).toHaveLength(10);
      for (const stored of securityRepo.codes) {
        expect(codes).not.toContain(stored.codeHash);
        // bcrypt hashes, so a stolen table is not a set of working codes.
        expect(stored.codeHash.startsWith('$2')).toBe(true);
      }
    });

    it('hashes the NORMALISED code so hand-typed input matches', async () => {
      const [code] = await service.issueRecoveryCodes('admin-1');
      const stored = securityRepo.codes[0]!;
      expect(compareSync(normalizeRecoveryCode(code!), stored.codeHash)).toBe(true);
    });

    it('accepts a valid code and marks it used', async () => {
      const codes = await service.issueRecoveryCodes('admin-1');
      expect(await service.consumeRecoveryCode('admin-1', codes[0]!)).toBe(true);
      expect(await service.countRemainingRecoveryCodes('admin-1')).toBe(9);
    });

    it('accepts a code typed without its separator or in lower case', async () => {
      const codes = await service.issueRecoveryCodes('admin-1');
      const messy = ` ${codes[0]!.toLowerCase().replace('-', '')} `;
      expect(await service.consumeRecoveryCode('admin-1', messy)).toBe(true);
    });

    it('refuses to spend the same code twice', async () => {
      const codes = await service.issueRecoveryCodes('admin-1');
      expect(await service.consumeRecoveryCode('admin-1', codes[0]!)).toBe(true);
      expect(await service.consumeRecoveryCode('admin-1', codes[0]!)).toBe(false);
    });

    it('refuses a code belonging to a different admin', async () => {
      const codes = await service.issueRecoveryCodes('admin-1');
      await service.issueRecoveryCodes('admin-2');
      expect(await service.consumeRecoveryCode('admin-2', codes[0]!)).toBe(false);
    });

    it('rejects garbage without scanning the table', async () => {
      await service.issueRecoveryCodes('admin-1');
      expect(await service.consumeRecoveryCode('admin-1', 'nope')).toBe(false);
      expect(await service.consumeRecoveryCode('admin-1', '')).toBe(false);
    });

    it('invalidates the whole previous set on regeneration', async () => {
      const first = await service.issueRecoveryCodes('admin-1');
      const second = await service.issueRecoveryCodes('admin-1');

      expect(await service.consumeRecoveryCode('admin-1', first[0]!)).toBe(false);
      expect(await service.consumeRecoveryCode('admin-1', second[0]!)).toBe(true);
    });

    it('clears codes outright when the authenticator is reset', async () => {
      const codes = await service.issueRecoveryCodes('admin-1');
      await service.clearRecoveryCodes('admin-1');

      expect(await service.countRemainingRecoveryCodes('admin-1')).toBe(0);
      // No standing password-only bypass survives a 2FA reset.
      expect(await service.consumeRecoveryCode('admin-1', codes[0]!)).toBe(false);
    });
  });
});
