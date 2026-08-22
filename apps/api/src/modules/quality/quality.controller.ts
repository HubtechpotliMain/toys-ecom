import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  IsBoolean,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { AdminOnly, Public, RequirePermissions } from '../../common/decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { RequireSignedRequest } from '../../common/guards/signed-request.guard';
import { QualityService } from './quality.service';
import { QUALITY_GATE_CHECKS } from './quality.constants';

class StartRunDto {
  @IsString() suiteSlug!: string;
  @IsOptional() @IsString() commitSha?: string;
  @IsOptional() @IsString() branch?: string;
}

class ReportResultDto {
  @IsNumber() @Min(0) passed!: number;
  @IsNumber() @Min(0) failed!: number;
  @IsOptional() @IsNumber() skipped?: number;
  @IsOptional() @IsNumber() durationMs?: number;
  @IsOptional() @IsNumber() coveragePct?: number;
  @IsOptional() @IsObject() report?: Record<string, unknown>;
}

class IngestCiDto {
  @IsString() suiteSlug!: string;
  @IsString() suiteType!: string;
  @IsNumber() @Min(0) passed!: number;
  @IsNumber() @Min(0) failed!: number;
  @IsOptional() @IsNumber() skipped?: number;
  @IsOptional() @IsNumber() durationMs?: number;
  @IsOptional() @IsNumber() coveragePct?: number;
  @IsOptional() @IsString() commitSha?: string;
  @IsOptional() @IsString() branch?: string;
  @IsOptional() @IsObject() report?: Record<string, unknown>;
}

class CoverageDto {
  @IsString() scope!: string;
  @IsNumber() linesPct!: number;
  @IsOptional() @IsNumber() branchesPct?: number;
  @IsOptional() @IsNumber() functionsPct?: number;
  @IsOptional() @IsNumber() statementsPct?: number;
  @IsOptional() @IsNumber() thresholdPct?: number;
  @IsOptional() @IsString() commitSha?: string;
}

class GateDto {
  @IsObject() checks!: Record<string, boolean>;
  @IsOptional() @IsString() commitSha?: string;
  @IsOptional() @IsString() branch?: string;
  @IsOptional() @IsBoolean() blocking?: boolean;
  @IsOptional() @IsString() gateName?: string;
}

class ContractValidateDto {
  @IsObject() payload!: Record<string, unknown>;
}

class A11yDto {
  @IsNumber() score!: number;
  @IsOptional() violations?: Array<{ id: string; impact?: string; description?: string }>;
  @IsOptional() @IsString() page?: string;
  @IsOptional() @IsString() commitSha?: string;
}

class VisualDto {
  @IsString() page!: string;
  @IsBoolean() changed!: boolean;
  @IsOptional() @IsNumber() diffPct?: number;
  @IsOptional() @IsString() commitSha?: string;
}

class LighthouseDto {
  @IsString() url!: string;
  @IsNumber() performance!: number;
  @IsNumber() accessibility!: number;
  @IsNumber() bestPractices!: number;
  @IsNumber() seo!: number;
  @IsOptional() @IsNumber() lcpMs?: number;
  @IsOptional() @IsString() commitSha?: string;
}

class DefectDto {
  @IsString() title!: string;
  @IsOptional() @IsString() severity?: string;
  @IsOptional() @IsString() module?: string;
  @IsOptional() @IsString() source?: string;
  @IsOptional() @IsString() linkedTestSlug?: string;
}

@Controller()
@ApiTags('Quality')
export class QualityController {
  constructor(private readonly quality: QualityService) {}

  /** CI webhook — requires an HMAC-signed request (X-Signature/X-Timestamp, API_SIGNING_SECRET). See SignedRequestGuard. */
  @Public()
  @RequireSignedRequest()
  @Post('quality/ci/ingest')
  @ApiOperation({ summary: 'Ingest CI test results into Quality Platform' })
  ingestCi(@Body() dto: IngestCiDto) {
    return this.quality.ingestCiResult(dto);
  }

  @Public()
  @RequireSignedRequest()
  @Post('quality/ci/coverage')
  recordCoveragePublic(@Body() dto: CoverageDto) {
    return this.quality.recordCoverage(dto);
  }

  @Public()
  @RequireSignedRequest()
  @Post('quality/ci/gate')
  evaluateGatePublic(@Body() dto: GateDto) {
    return this.quality.evaluateGate({
      checks: dto.checks as never,
      commitSha: dto.commitSha,
      branch: dto.branch,
      blocking: dto.blocking,
      gateName: dto.gateName,
    });
  }

  @Public()
  @RequireSignedRequest()
  @Post('quality/ci/lighthouse')
  @ApiOperation({ summary: 'Ingest Lighthouse CI scores into Quality Platform' })
  lighthousePublic(@Body() dto: LighthouseDto) {
    return this.quality.ingestLighthouse(dto);
  }

  @AdminOnly()
  @RequirePermissions('quality:read')
  @ApiBearerAuth()
  @Get('admin/quality/dashboard')
  dashboard() {
    return this.quality.getDashboard();
  }

  @AdminOnly()
  @RequirePermissions('quality:read')
  @ApiBearerAuth()
  @Get('admin/quality/tests')
  tests() {
    return this.quality.listSuites();
  }

  @AdminOnly()
  @RequirePermissions('quality:read')
  @ApiBearerAuth()
  @Get('admin/quality/reports')
  reports(@Query('suiteSlug') suiteSlug?: string, @Query('limit') limit?: string) {
    return this.quality.listRuns({
      suiteSlug,
      limit: limit ? Number(limit) : 50,
    });
  }

  @AdminOnly()
  @RequirePermissions('quality:write')
  @ApiBearerAuth()
  @Post('admin/quality/tests/start')
  startRun(@Body() dto: StartRunDto, @CurrentUser() user: JwtPayload) {
    return this.quality.startRun({ ...dto, triggeredBy: user.sub, triggerSource: 'admin' });
  }

  @AdminOnly()
  @RequirePermissions('quality:write')
  @ApiBearerAuth()
  @Post('admin/quality/tests/:runId/result')
  reportResult(@Param('runId') runId: string, @Body() dto: ReportResultDto) {
    return this.quality.reportResult(runId, dto);
  }

  @AdminOnly()
  @RequirePermissions('quality:read')
  @ApiBearerAuth()
  @Get('admin/quality/coverage')
  coverage(@Query('scope') scope?: string) {
    return this.quality.listCoverage(scope);
  }

  @AdminOnly()
  @RequirePermissions('quality:write')
  @ApiBearerAuth()
  @Post('admin/quality/coverage')
  recordCoverage(@Body() dto: CoverageDto) {
    return this.quality.recordCoverage(dto);
  }

  @AdminOnly()
  @RequirePermissions('quality:read')
  @ApiBearerAuth()
  @Get('admin/quality/coverage/thresholds')
  coverageThresholds() {
    return this.quality.coverageThresholds();
  }

  @AdminOnly()
  @RequirePermissions('quality:read')
  @ApiBearerAuth()
  @Get('admin/quality/performance')
  performance() {
    return this.quality.getPerformanceReport();
  }

  @AdminOnly()
  @RequirePermissions('quality:read')
  @ApiBearerAuth()
  @Get('admin/quality/security')
  security() {
    return this.quality.getSecurityReport();
  }

  @AdminOnly()
  @RequirePermissions('quality:read')
  @ApiBearerAuth()
  @Get('admin/quality/gates')
  gates() {
    return this.quality.listGates();
  }

  @AdminOnly()
  @RequirePermissions('quality:write')
  @ApiBearerAuth()
  @Post('admin/quality/gates/evaluate')
  evaluateGate(@Body() dto: GateDto) {
    return this.quality.evaluateGate({
      checks: dto.checks as never,
      commitSha: dto.commitSha,
      branch: dto.branch,
      blocking: dto.blocking,
      gateName: dto.gateName,
    });
  }

  @AdminOnly()
  @RequirePermissions('quality:read')
  @ApiBearerAuth()
  @Get('admin/quality/gates/checks')
  gateChecks() {
    return { checks: QUALITY_GATE_CHECKS };
  }

  @AdminOnly()
  @RequirePermissions('quality:read')
  @ApiBearerAuth()
  @Get('admin/quality/contracts')
  contracts() {
    return this.quality.listContracts();
  }

  @AdminOnly()
  @RequirePermissions('quality:write')
  @ApiBearerAuth()
  @Post('admin/quality/contracts/:slug/validate')
  validateContract(@Param('slug') slug: string, @Body() dto: ContractValidateDto) {
    return this.quality.validateContract(slug, dto.payload);
  }

  @AdminOnly()
  @RequirePermissions('quality:write')
  @ApiBearerAuth()
  @Post('admin/quality/a11y')
  a11y(@Body() dto: A11yDto) {
    return this.quality.ingestA11y(dto);
  }

  @AdminOnly()
  @RequirePermissions('quality:write')
  @ApiBearerAuth()
  @Post('admin/quality/visual')
  visual(@Body() dto: VisualDto) {
    return this.quality.ingestVisual(dto);
  }

  @AdminOnly()
  @RequirePermissions('quality:write')
  @ApiBearerAuth()
  @Post('admin/quality/lighthouse')
  lighthouse(@Body() dto: LighthouseDto) {
    return this.quality.ingestLighthouse(dto);
  }

  @AdminOnly()
  @RequirePermissions('quality:read')
  @ApiBearerAuth()
  @Get('admin/quality/journeys')
  journeys() {
    return {
      e2e: this.quality.e2eJourneys(),
      visual: this.quality.visualPages(),
    };
  }

  @AdminOnly()
  @RequirePermissions('quality:read')
  @ApiBearerAuth()
  @Get('admin/quality/defects')
  defects(@Query('status') status?: string) {
    return this.quality.listDefects(status);
  }

  @AdminOnly()
  @RequirePermissions('quality:write')
  @ApiBearerAuth()
  @Post('admin/quality/defects')
  createDefect(@Body() dto: DefectDto) {
    return this.quality.createDefect(dto);
  }

  @AdminOnly()
  @RequirePermissions('quality:write')
  @ApiBearerAuth()
  @Post('admin/quality/defects/:id/resolve')
  resolveDefect(@Param('id') id: string) {
    return this.quality.resolveDefect(id);
  }

  @AdminOnly()
  @RequirePermissions('quality:read')
  @ApiBearerAuth()
  @Get('admin/quality/budgets')
  budgets() {
    return this.quality.listBudgets();
  }
}
