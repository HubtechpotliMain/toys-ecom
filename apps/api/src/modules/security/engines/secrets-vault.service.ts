import { Injectable, Inject, NotFoundException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { encryptAesGcm, decryptAesGcm } from '@repo/utils';
import { createDatabase, securitySecretsMeta } from '@repo/database';
import { DRIZZLE } from '../../../common/constants';
import { AppConfigService } from '../../../config/config.service';
import { SecurityAuditGatewayService } from './security-audit-gateway.service';

/**
 * Application secrets vault — stores encrypted secret values in DB.
 * Complements env vars for rotatable runtime secrets (webhooks, partner keys).
 */
@Injectable()
export class SecretsVaultService {
  constructor(
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
    private readonly config: AppConfigService,
    private readonly audit: SecurityAuditGatewayService,
  ) {}

  private get db() {
    return this.drizzle.db;
  }

  async listMeta() {
    const rows = await this.db.select().from(securitySecretsMeta);
    return rows.map((r) => ({
      id: r.id,
      keyName: r.keyName,
      description: r.description,
      rotatedAt: r.rotatedAt,
      createdAt: r.createdAt,
      hasValue: Boolean(r.ciphertext),
    }));
  }

  async put(keyName: string, plaintext: string, opts?: { description?: string; adminId?: string }) {
    const ciphertext = encryptAesGcm(plaintext, this.config.fieldEncryptionKey);
    const existing = await this.db
      .select()
      .from(securitySecretsMeta)
      .where(eq(securitySecretsMeta.keyName, keyName))
      .limit(1);

    let row;
    if (existing[0]) {
      [row] = await this.db
        .update(securitySecretsMeta)
        .set({
          ciphertext,
          description: opts?.description ?? existing[0].description,
          rotatedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(securitySecretsMeta.keyName, keyName))
        .returning();
    } else {
      [row] = await this.db
        .insert(securitySecretsMeta)
        .values({
          keyName,
          ciphertext,
          description: opts?.description,
          createdBy: opts?.adminId,
          rotatedAt: new Date(),
        })
        .returning();
    }

    await this.audit.record({
      eventType: 'security_policy_updated',
      severity: 'high',
      actorType: 'admin',
      actorId: opts?.adminId,
      payload: { action: 'secret.put', keyName },
      mirrorAdminAudit: true,
      adminAction: 'secrets.put',
    });

    return { keyName: row!.keyName, rotatedAt: row!.rotatedAt };
  }

  async get(keyName: string): Promise<string> {
    const [row] = await this.db
      .select()
      .from(securitySecretsMeta)
      .where(eq(securitySecretsMeta.keyName, keyName))
      .limit(1);
    if (!row) throw new NotFoundException(`Secret not found: ${keyName}`);
    return decryptAesGcm(row.ciphertext, this.config.fieldEncryptionKey);
  }

  async getOrEnv(keyName: string, envFallback?: string | null): Promise<string | null> {
    try {
      return await this.get(keyName);
    } catch {
      return envFallback ?? null;
    }
  }

  async remove(keyName: string, adminId?: string) {
    await this.db.delete(securitySecretsMeta).where(eq(securitySecretsMeta.keyName, keyName));
    await this.audit.record({
      eventType: 'security_policy_updated',
      severity: 'high',
      actorType: 'admin',
      actorId: adminId,
      payload: { action: 'secret.delete', keyName },
      mirrorAdminAudit: true,
      adminAction: 'secrets.delete',
    });
    return { deleted: true, keyName };
  }
}
