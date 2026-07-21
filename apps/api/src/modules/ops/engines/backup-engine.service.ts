import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { OpsRepository } from '../ops.repository';
import { BACKUP_TYPES } from '../ops.constants';

@Injectable()
export class BackupEngineService {
  constructor(private readonly repo: OpsRepository) {}

  list(opts?: Parameters<OpsRepository['listBackups']>[0]) {
    return this.repo.listBackups(opts);
  }

  async start(input: {
    backupType: string;
    environment: string;
    schedule?: string;
    metadata?: Record<string, unknown>;
  }) {
    const backupType = BACKUP_TYPES.includes(input.backupType as never)
      ? input.backupType
      : 'database';
    const [row] = await this.repo.createBackup({
      backupType,
      environment: input.environment,
      schedule: input.schedule,
      status: 'running',
      metadata: input.metadata,
    });
    return row;
  }

  async complete(
    id: string,
    input: {
      status: 'success' | 'failed';
      storageUri?: string;
      sizeBytes?: number;
      checksum?: string;
      verified?: boolean;
      errorMessage?: string;
      metadata?: Record<string, unknown>;
    },
  ) {
    const [row] = await this.repo.updateBackup(id, {
      status: input.status,
      storageUri: input.storageUri,
      sizeBytes: input.sizeBytes,
      checksum: input.checksum,
      verified: input.verified ?? false,
      finishedAt: new Date(),
      errorMessage: input.errorMessage,
      metadata: input.metadata,
    });
    return row;
  }

  /** Mark verified after restore dry-run */
  async verify(id: string, ok: boolean, notes?: string) {
    const [row] = await this.repo.updateBackup(id, {
      verified: ok,
      metadata: { verifiedAt: new Date().toISOString(), notes },
    });
    return row;
  }

  /** Deterministic checksum helper for CI artifacts */
  checksumPayload(payload: string | Buffer) {
    return createHash('sha256').update(payload).digest('hex');
  }

  schedulePolicy() {
    return {
      database: { daily: true, weekly: true, monthly: true },
      media: { daily: true, weekly: true },
      config: { daily: true },
      rpoHours: 24,
      rtoHours: 1,
    };
  }
}
