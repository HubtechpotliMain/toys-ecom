import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';
import type { Request } from 'express';
import { AdminOnly, Public, RequirePermissions } from '../../common/decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { SecurityService } from './security.service';
import {
  CONSENT_TYPES,
  DATA_REQUEST_TYPES,
  FRAUD_SIGNAL_TYPES,
} from './security.constants';

class FraudEvaluateDto {
  @IsIn(FRAUD_SIGNAL_TYPES as unknown as string[])
  signalType!: (typeof FRAUD_SIGNAL_TYPES)[number];
  @IsOptional() @IsUUID() userId?: string;
  @IsOptional() @IsUUID() orderId?: string;
  @IsOptional() @IsString() ipAddress?: string;
  @IsOptional() @IsObject() context?: Record<string, unknown>;
}

class PolicyUpdateDto {
  @IsObject() config!: Record<string, unknown>;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

class ConsentDto {
  @IsIn(CONSENT_TYPES as unknown as string[])
  consentType!: (typeof CONSENT_TYPES)[number];
  @IsBoolean() granted!: boolean;
  @IsOptional() @IsString() guestId?: string;
  @IsOptional() @IsString() source?: string;
}

class DataRequestDto {
  @IsEmail() email!: string;
  @IsIn(DATA_REQUEST_TYPES as unknown as string[])
  requestType!: (typeof DATA_REQUEST_TYPES)[number];
  @IsOptional() @IsObject() payload?: Record<string, unknown>;
}

class ProcessDataRequestDto {
  @IsIn(['completed', 'rejected']) status!: 'completed' | 'rejected';
  @IsOptional() @IsString() notes?: string;
}

class FileValidateDto {
  @IsString() mimeType!: string;
  @IsNumber() @Min(1) sizeBytes!: number;
  @IsOptional() @IsString() filename?: string;
}

class BotChallengeDto {
  @IsIn(['login', 'registration', 'checkout', 'search', 'api'])
  surface!: 'login' | 'registration' | 'checkout' | 'search' | 'api';
  @IsOptional() @IsNumber() failureCount?: number;
  @IsOptional() @IsString() ipAddress?: string;
}

class ThreatRaiseDto {
  @IsString() alertType!: string;
  @IsString() title!: string;
  @IsOptional() @IsString() severity?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsObject() metadata?: Record<string, unknown>;
}

@Controller()
@ApiTags('Security')
export class SecurityController {
  constructor(private readonly security: SecurityService) {}

  // ── Public / customer compliance ──────────────────────────

  @Public()
  @Post('security/compliance/consent')
  @ApiOperation({ summary: 'Record cookie / privacy consent' })
  recordConsent(@Body() dto: ConsentDto, @Req() req: Request, @CurrentUser() user?: JwtPayload) {
    return this.security.recordConsent({
      ...dto,
      userId: user?.sub,
      ipAddress: req.ip,
    });
  }

  @Post('security/compliance/data-requests')
  @ApiOperation({ summary: 'Request data export or account deletion (GDPR/DPDP)' })
  createDataRequest(@Body() dto: DataRequestDto, @CurrentUser() user: JwtPayload) {
    return this.security.createDataRequest({
      ...dto,
      userId: user.sub,
    });
  }

  @Public()
  @Post('security/bot/challenge')
  @ApiOperation({ summary: 'Check whether CAPTCHA challenge is required' })
  botChallenge(@Body() dto: BotChallengeDto) {
    return this.security.botChallenge(dto.surface, {
      failureCount: dto.failureCount,
      ipAddress: dto.ipAddress,
    });
  }

  @AdminOnly()
  @RequirePermissions('fraud:write')
  @ApiBearerAuth()
  @Post('admin/security/fraud/evaluate')
  @ApiOperation({ summary: 'Evaluate fraud risk (admin / service)' })
  evaluateFraud(@Body() dto: FraudEvaluateDto) {
    return this.security.evaluateFraud(dto);
  }

  @AdminOnly()
  @RequirePermissions('security:read')
  @ApiBearerAuth()
  @Post('admin/security/files/validate')
  validateFile(@Body() dto: FileValidateDto, @CurrentUser() user: JwtPayload) {
    return this.security.validateUpload({ ...dto, actorId: user.sub });
  }

  // ── Admin Security Platform ───────────────────────────────

  @AdminOnly()
  @RequirePermissions('security:read')
  @ApiBearerAuth()
  @Get('admin/security/overview')
  overview() {
    return this.security.getOverview();
  }

  @AdminOnly()
  @RequirePermissions('security:read')
  @ApiBearerAuth()
  @Get('admin/security/sessions/customer/:userId')
  customerSessions(@Param('userId') userId: string) {
    return this.security.listCustomerSessions(userId);
  }

  @AdminOnly()
  @RequirePermissions('security:read')
  @ApiBearerAuth()
  @Get('admin/security/sessions/admin/:adminId')
  adminSessions(@Param('adminId') adminId: string) {
    return this.security.listAdminSessions(adminId);
  }

  @AdminOnly()
  @RequirePermissions('security:manage')
  @ApiBearerAuth()
  @Post('admin/security/sessions/customer/:userId/:sessionId/revoke')
  revokeCustomer(
    @Param('userId') userId: string,
    @Param('sessionId') sessionId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.security.revokeCustomerSession(userId, sessionId, user.sub);
  }

  @AdminOnly()
  @RequirePermissions('security:manage')
  @ApiBearerAuth()
  @Post('admin/security/sessions/customer/:userId/force-logout')
  forceLogout(@Param('userId') userId: string, @CurrentUser() user: JwtPayload) {
    return this.security.forceLogoutCustomer(userId, user.sub);
  }

  @AdminOnly()
  @RequirePermissions('security:manage')
  @ApiBearerAuth()
  @Post('admin/security/sessions/admin/:adminId/:sessionId/revoke')
  revokeAdmin(
    @Param('adminId') adminId: string,
    @Param('sessionId') sessionId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.security.revokeAdminSession(adminId, sessionId, user.sub);
  }

  @AdminOnly()
  @RequirePermissions('security:read')
  @ApiBearerAuth()
  @Get('admin/security/permissions')
  permissions() {
    return this.security.permissionCatalog();
  }

  @AdminOnly()
  @RequirePermissions('security:read')
  @ApiBearerAuth()
  @Get('admin/security/roles')
  @ApiOperation({ summary: 'Roles are managed via RBAC; returns pointer + permission catalog' })
  roles() {
    return {
      managedVia: '/v1/admin/rbac/roles',
      catalog: this.security.permissionCatalog(),
    };
  }

  @AdminOnly()
  @RequirePermissions('security:read')
  @ApiBearerAuth()
  @Get('admin/security/policies')
  policies() {
    return this.security.listPolicies();
  }

  @AdminOnly()
  @RequirePermissions('security:write')
  @ApiBearerAuth()
  @Patch('admin/security/policies/:slug')
  updatePolicy(@Param('slug') slug: string, @Body() dto: PolicyUpdateDto) {
    return this.security.updatePolicy(slug, dto.config, dto.isActive);
  }

  @AdminOnly()
  @RequirePermissions('security:read')
  @ApiBearerAuth()
  @Get('admin/security/audit')
  audit(
    @Query('eventType') eventType?: string,
    @Query('severity') severity?: string,
    @Query('limit') limit?: string,
  ) {
    return this.security.listSecurityEvents({
      eventType,
      severity,
      limit: limit ? Number(limit) : 50,
    });
  }

  @AdminOnly()
  @RequirePermissions('audit:read')
  @ApiBearerAuth()
  @Get('admin/security/audit/classic')
  classicAudit(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('module') module?: string,
  ) {
    return this.security.listClassicAudit({
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 50,
      module,
    });
  }

  @AdminOnly()
  @RequirePermissions('fraud:read')
  @ApiBearerAuth()
  @Get('admin/security/fraud')
  fraud(@Query('status') status?: string) {
    return this.security.listFraud(status);
  }

  @AdminOnly()
  @RequirePermissions('fraud:write')
  @ApiBearerAuth()
  @Post('admin/security/fraud/:id/resolve')
  resolveFraud(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.security.resolveFraud(id, user.sub);
  }

  @AdminOnly()
  @RequirePermissions('compliance:read')
  @ApiBearerAuth()
  @Get('admin/security/compliance')
  compliance() {
    return this.security.complianceOverview();
  }

  @AdminOnly()
  @RequirePermissions('compliance:read')
  @ApiBearerAuth()
  @Get('admin/security/compliance/data-requests')
  dataRequests(@Query('status') status?: string) {
    return this.security.listDataRequests(status);
  }

  @AdminOnly()
  @RequirePermissions('compliance:write')
  @ApiBearerAuth()
  @Post('admin/security/compliance/data-requests/:id/process')
  processDataRequest(
    @Param('id') id: string,
    @Body() dto: ProcessDataRequestDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.security.processDataRequest(id, user.sub, dto.status, dto.notes);
  }

  @AdminOnly()
  @RequirePermissions('security:read')
  @ApiBearerAuth()
  @Get('admin/security/threats')
  threats(@Query('status') status?: string) {
    return this.security.listThreats(status);
  }

  @AdminOnly()
  @RequirePermissions('security:write')
  @ApiBearerAuth()
  @Post('admin/security/threats')
  raiseThreat(@Body() dto: ThreatRaiseDto) {
    return this.security.raiseThreat(dto);
  }

  @AdminOnly()
  @RequirePermissions('security:write')
  @ApiBearerAuth()
  @Post('admin/security/threats/:id/acknowledge')
  ackThreat(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.security.acknowledgeThreat(id, user.sub);
  }

  @AdminOnly()
  @RequirePermissions('security:write')
  @ApiBearerAuth()
  @Post('admin/security/threats/scan')
  scanThreats() {
    return this.security.scanThreats();
  }

  // ── Phase 18.1–18.6 surfaces ──────────────────────────────

  @Public()
  @Get('security/captcha/config')
  captchaConfig() {
    return this.security.captchaConfig();
  }

  @Public()
  @Post('security/captcha/verify')
  verifyCaptcha(@Body() body: { token?: string }, @Req() req: Request) {
    return this.security.verifyCaptcha(body.token, req.ip);
  }

  @AdminOnly()
  @RequirePermissions('security:read')
  @ApiBearerAuth()
  @Get('admin/security/abac/policies')
  abacPolicies() {
    return this.security.listAbacPolicies();
  }

  @AdminOnly()
  @RequirePermissions('security:write')
  @ApiBearerAuth()
  @Post('admin/security/abac/evaluate')
  evaluateAbac(
    @Body()
    body: {
      subject: { sub?: string; roles?: string[]; permissions?: string[] };
      resource: { type: string; id?: string; attributes?: Record<string, unknown> };
      action: string;
    },
  ) {
    return this.security.evaluateAbac(body);
  }

  @AdminOnly()
  @RequirePermissions('security:manage')
  @ApiBearerAuth()
  @Get('admin/security/secrets')
  listSecrets() {
    return this.security.listSecrets();
  }

  @AdminOnly()
  @RequirePermissions('security:manage')
  @ApiBearerAuth()
  @Post('admin/security/secrets')
  putSecret(
    @Body() body: { keyName: string; value: string; description?: string },
    @CurrentUser() user: JwtPayload,
  ) {
    return this.security.putSecret(body.keyName, body.value, {
      description: body.description,
      adminId: user.sub,
    });
  }

  @AdminOnly()
  @RequirePermissions('security:manage')
  @ApiBearerAuth()
  @Post('admin/security/secrets/:keyName/delete')
  deleteSecret(@Param('keyName') keyName: string, @CurrentUser() user: JwtPayload) {
    return this.security.deleteSecret(keyName, user.sub);
  }

  @AdminOnly()
  @RequirePermissions('security:read')
  @ApiBearerAuth()
  @Get('admin/security/alerts/channels')
  alertChannels() {
    return this.security.listAlertChannels();
  }

  @AdminOnly()
  @RequirePermissions('security:write')
  @ApiBearerAuth()
  @Post('admin/security/alerts/channels')
  upsertAlertChannel(
    @Body()
    body: {
      name: string;
      channelType: string;
      config?: Record<string, unknown>;
      minSeverity?: string;
      isActive?: boolean;
    },
  ) {
    return this.security.upsertAlertChannel(body);
  }

  @AdminOnly()
  @RequirePermissions('security:write')
  @ApiBearerAuth()
  @Post('admin/security/alerts/test')
  testAlert(@Body() body: { title?: string; severity?: string; description?: string }) {
    return this.security.dispatchAlert({
      title: body.title ?? 'Security platform test alert',
      severity: body.severity ?? 'high',
      description: body.description ?? 'Manual test from admin console',
      source: 'admin-test',
    });
  }

  @AdminOnly()
  @RequirePermissions('compliance:write')
  @ApiBearerAuth()
  @Post('admin/security/compliance/data-requests/:id/export')
  completeExport(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.security.completeExport(id, user.sub);
  }

  @AdminOnly()
  @RequirePermissions('compliance:write')
  @ApiBearerAuth()
  @Post('admin/security/compliance/data-requests/:id/hard-delete')
  hardDelete(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.security.executeHardDelete(id, user.sub);
  }

  @AdminOnly()
  @RequirePermissions('security:read')
  @ApiBearerAuth()
  @Get('admin/security/pen-test')
  penTest() {
    return this.security.penTestSummary();
  }

  @AdminOnly()
  @RequirePermissions('security:write')
  @ApiBearerAuth()
  @Post('admin/security/pen-test/:id')
  updatePenTest(
    @Param('id') id: string,
    @Body() body: { status: 'pending' | 'pass' | 'fail' | 'mitigated'; notes?: string },
    @CurrentUser() user: JwtPayload,
  ) {
    return this.security.updatePenTest(id, body.status, {
      notes: body.notes,
      adminId: user.sub,
    });
  }
}
