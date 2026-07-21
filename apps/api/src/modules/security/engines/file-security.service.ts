import { BadRequestException, Injectable } from '@nestjs/common';
import { DEFAULT_FILE_POLICY } from '../security.constants';
import { PermissionPolicyService } from './permission-policy.service';
import { SecurityAuditGatewayService } from './security-audit-gateway.service';
import { VirusScannerService } from './virus-scanner.service';

/**
 * File security — validation + virus-scan via VirusScannerService.
 */
@Injectable()
export class FileSecurityService {
  constructor(
    private readonly policies: PermissionPolicyService,
    private readonly audit: SecurityAuditGatewayService,
    private readonly virusScanner: VirusScannerService,
  ) {}

  async validateUpload(input: {
    mimeType: string;
    sizeBytes: number;
    filename?: string;
    actorId?: string;
    buffer?: Buffer;
  }) {
    const policy = await this.policies.getPolicyConfig('file-upload', {
      ...DEFAULT_FILE_POLICY,
    });

    const allowed = [...(policy.allowedMime ?? DEFAULT_FILE_POLICY.allowedMime)] as string[];
    if (!allowed.includes(input.mimeType)) {
      await this.audit.record({
        eventType: 'file_upload_rejected',
        severity: 'medium',
        actorId: input.actorId,
        payload: { reason: 'mime', mimeType: input.mimeType, filename: input.filename },
      });
      throw new BadRequestException(`File type not allowed: ${input.mimeType}`);
    }

    const maxBytes = policy.maxBytes ?? DEFAULT_FILE_POLICY.maxBytes;
    if (input.sizeBytes > maxBytes) {
      await this.audit.record({
        eventType: 'file_upload_rejected',
        severity: 'medium',
        actorId: input.actorId,
        payload: { reason: 'size', sizeBytes: input.sizeBytes, maxBytes },
      });
      throw new BadRequestException(`File exceeds max size of ${maxBytes} bytes`);
    }

    const virusScan = await this.runVirusScanHook({
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
      filename: input.filename,
      buffer: input.buffer,
      enabled: Boolean(policy.virusScanHook),
    });

    if (virusScan.status === 'infected') {
      await this.audit.record({
        eventType: 'file_upload_rejected',
        severity: 'high',
        actorId: input.actorId,
        payload: { reason: 'virus', filename: input.filename, detail: virusScan.detail },
      });
      throw new BadRequestException('File failed virus scan');
    }

    return {
      ok: true,
      requireSignedUrl: Boolean(policy.requireSignedUrl ?? true),
      virusScan,
    };
  }

  async runVirusScanHook(input: {
    mimeType: string;
    sizeBytes: number;
    filename?: string;
    buffer?: Buffer;
    enabled: boolean;
  }) {
    if (!input.enabled) {
      return { status: 'skipped' as const, provider: null };
    }
    const result = await this.virusScanner.scan({
      buffer: input.buffer,
      filename: input.filename,
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
    });
    return {
      ...result,
      scannedAt: new Date().toISOString(),
      filename: input.filename,
    };
  }
}
