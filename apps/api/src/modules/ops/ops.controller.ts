import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  IsBoolean,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
} from 'class-validator';
import type { Response } from 'express';
import { AdminOnly, Public, RequirePermissions } from '../../common/decorators';
import { RequireSignedRequest } from '../../common/guards/signed-request.guard';
import { OpsService } from './ops.service';

class DeployCiDto {
  @IsString() environment!: string;
  @IsString() service!: string;
  @IsOptional() @IsString() strategy?: string;
  @IsOptional() @IsString() version?: string;
  @IsOptional() @IsString() commitSha?: string;
  @IsOptional() @IsString() branch?: string;
  @IsOptional() @IsString() imageTag?: string;
  @IsOptional() @IsString() triggeredBy?: string;
  @IsOptional() @IsString() status?: 'success' | 'failed' | 'rolled_back';
  @IsOptional() @IsString() deploymentId?: string;
  @IsOptional() @IsObject() verification?: Record<string, unknown>;
  @IsOptional() @IsObject() metadata?: Record<string, unknown>;
}

class BackupCiDto {
  @IsOptional() @IsString() backupId?: string;
  @IsString() backupType!: string;
  @IsString() environment!: string;
  @IsOptional() @IsString() schedule?: string;
  @IsOptional() @IsString() status?: 'success' | 'failed';
  @IsOptional() @IsString() storageUri?: string;
  @IsOptional() @IsNumber() sizeBytes?: number;
  @IsOptional() @IsString() checksum?: string;
  @IsOptional() @IsBoolean() verified?: boolean;
  @IsOptional() @IsString() errorMessage?: string;
}

class AlertCiDto {
  @IsString() alertKey!: string;
  @IsOptional() @IsString() title?: string;
  @IsOptional() @IsString() severity?: string;
  @IsOptional() @IsString() service?: string;
  @IsOptional() @IsString() environment?: string;
  @IsOptional() @IsString() message?: string;
}

class IncidentDto {
  @IsString() title!: string;
  @IsOptional() @IsString() severity?: string;
  @IsOptional() @IsString() service?: string;
  @IsOptional() @IsString() environment?: string;
}

class ResolveIncidentDto {
  @IsOptional() @IsString() rootCause?: string;
  @IsOptional() @IsString() postMortem?: string;
}

class RollbackDto {
  @IsString() environment!: string;
  @IsString() service!: string;
  @IsOptional() @IsString() reason?: string;
}

@Controller()
@ApiTags('Ops')
export class OpsController {
  constructor(private readonly ops: OpsService) {}

  @Public()
  @Get('ops/health')
  @ApiOperation({ summary: 'Aggregate platform health (DB, Redis, search, AI, …)' })
  health(@Query('environment') environment?: string) {
    return this.ops.probeHealth(environment);
  }

  @Public()
  @Get('ops/metrics')
  @ApiOperation({ summary: 'Prometheus text metrics' })
  async metrics(@Res() res: Response) {
    const body = await this.ops.prometheusMetrics();
    res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
    res.send(body);
  }

  @Public()
  @RequireSignedRequest()
  @Post('ops/ci/deploy')
  @ApiOperation({ summary: 'CI: start or complete a deployment record. Requires an HMAC-signed request (X-Signature/X-Timestamp) — see SignedRequestGuard.' })
  async ciDeploy(@Body() dto: DeployCiDto) {
    if (dto.deploymentId && dto.status) {
      return this.ops.completeDeployment(dto.deploymentId, {
        status: dto.status,
        verification: dto.verification,
        metadata: dto.metadata,
        imageTag: dto.imageTag,
      });
    }
    const started = await this.ops.startDeployment({
      environment: dto.environment,
      service: dto.service,
      strategy: dto.strategy,
      version: dto.version,
      commitSha: dto.commitSha,
      branch: dto.branch,
      imageTag: dto.imageTag,
      triggeredBy: dto.triggeredBy,
      metadata: dto.metadata,
    });
    if (dto.status === 'success' || dto.status === 'failed') {
      if (!started) throw new Error('Failed to start deployment');
      return this.ops.completeDeployment(started.id, {
        status: dto.status,
        verification: dto.verification,
        metadata: dto.metadata,
      });
    }
    return started;
  }

  @Public()
  @RequireSignedRequest()
  @Post('ops/ci/backup')
  async ciBackup(@Body() dto: BackupCiDto) {
    if (dto.backupId && dto.status) {
      return this.ops.completeBackup(dto.backupId, {
        status: dto.status,
        storageUri: dto.storageUri,
        sizeBytes: dto.sizeBytes,
        checksum: dto.checksum,
        verified: dto.verified,
        errorMessage: dto.errorMessage,
      });
    }
    const job = await this.ops.startBackup({
      backupType: dto.backupType,
      environment: dto.environment,
      schedule: dto.schedule,
    });
    if (dto.status) {
      if (!job) throw new Error('Failed to start backup');
      return this.ops.completeBackup(job.id, {
        status: dto.status,
        storageUri: dto.storageUri,
        sizeBytes: dto.sizeBytes,
        checksum: dto.checksum,
        verified: dto.verified,
        errorMessage: dto.errorMessage,
      });
    }
    return job;
  }

  @Public()
  @RequireSignedRequest()
  @Post('ops/ci/alert')
  ciAlert(@Body() dto: AlertCiDto) {
    return this.ops.fireAlert(dto);
  }

  @AdminOnly()
  @RequirePermissions('ops:read')
  @ApiBearerAuth()
  @Get('admin/ops/dashboard')
  dashboard() {
    return this.ops.getDashboard();
  }

  @AdminOnly()
  @RequirePermissions('ops:read')
  @ApiBearerAuth()
  @Get('admin/ops/environments')
  environments() {
    return this.ops.listEnvironments();
  }

  @AdminOnly()
  @RequirePermissions('ops:read')
  @ApiBearerAuth()
  @Get('admin/ops/deployments')
  deployments(
    @Query('environment') environment?: string,
    @Query('service') service?: string,
  ) {
    return this.ops.listDeployments({ environment, service });
  }

  @AdminOnly()
  @RequirePermissions('ops:write')
  @ApiBearerAuth()
  @Post('admin/ops/deployments/rollback')
  rollback(@Body() dto: RollbackDto) {
    return this.ops.rollback(dto);
  }

  @AdminOnly()
  @RequirePermissions('ops:read')
  @ApiBearerAuth()
  @Get('admin/ops/backups')
  backups(@Query('backupType') backupType?: string) {
    return this.ops.listBackups({ backupType });
  }

  @AdminOnly()
  @RequirePermissions('ops:write')
  @ApiBearerAuth()
  @Post('admin/ops/backups/:id/verify')
  verifyBackup(@Param('id') id: string, @Body() body: { ok?: boolean; notes?: string }) {
    return this.ops.verifyBackup(id, body.ok !== false, body.notes);
  }

  @AdminOnly()
  @RequirePermissions('ops:read')
  @ApiBearerAuth()
  @Get('admin/ops/backups/policy')
  backupPolicy() {
    return this.ops.backupPolicy();
  }

  @AdminOnly()
  @RequirePermissions('ops:read')
  @ApiBearerAuth()
  @Get('admin/ops/incidents')
  incidents(@Query('status') status?: string) {
    return this.ops.listIncidents({ status });
  }

  @AdminOnly()
  @RequirePermissions('ops:write')
  @ApiBearerAuth()
  @Post('admin/ops/incidents')
  createIncident(@Body() dto: IncidentDto) {
    return this.ops.createIncident(dto);
  }

  @AdminOnly()
  @RequirePermissions('ops:write')
  @ApiBearerAuth()
  @Post('admin/ops/incidents/:id/acknowledge')
  ackIncident(@Param('id') id: string) {
    return this.ops.acknowledgeIncident(id);
  }

  @AdminOnly()
  @RequirePermissions('ops:write')
  @ApiBearerAuth()
  @Post('admin/ops/incidents/:id/resolve')
  resolveIncident(@Param('id') id: string, @Body() dto: ResolveIncidentDto) {
    return this.ops.resolveIncident(id, dto);
  }

  @AdminOnly()
  @RequirePermissions('ops:read')
  @ApiBearerAuth()
  @Get('admin/ops/alerts')
  alerts(@Query('status') status?: string) {
    return this.ops.listAlerts({ status });
  }

  @AdminOnly()
  @RequirePermissions('ops:read')
  @ApiBearerAuth()
  @Get('admin/ops/alerts/catalog')
  alertCatalog() {
    return this.ops.alertCatalog();
  }

  @AdminOnly()
  @RequirePermissions('ops:write')
  @ApiBearerAuth()
  @Post('admin/ops/alerts/:id/resolve')
  resolveAlert(@Param('id') id: string) {
    return this.ops.resolveAlert(id);
  }

  @AdminOnly()
  @RequirePermissions('ops:read')
  @ApiBearerAuth()
  @Get('admin/ops/strategies')
  strategies() {
    return this.ops.deployStrategies();
  }
}
