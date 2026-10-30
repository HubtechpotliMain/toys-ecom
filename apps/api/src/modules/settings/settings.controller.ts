import { Body, Controller, Get, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  BUSINESS_IDENTITY,
  BUSINESS_IDENTITY_PENDING_VERIFICATION,
  BUSINESS_IDENTITY_VERSION,
  RETIRED_GSTINS,
  isValidGstin,
} from '@repo/types';
import { AdminOnly, Public, RequirePermissions } from '../../common/decorators';
import { SettingsService } from './settings.service';

@ApiTags('settings')
@Controller()
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Public() @Get('settings/public') publicSettings() { return this.settings.getPublicSettings(); }
  @Public() @Get('feature-flags') flags() { return this.settings.getFeatureFlags(); }

  /**
   * Read-only. The business identity is defined in code (see @repo/types
   * business-identity) so that changing it is a reviewed, versioned deploy and
   * not an edit anyone with `settings:write` can make.
   */
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('settings:read') @Get('admin/business-identity')
  businessIdentity() {
    return {
      active: { ...BUSINESS_IDENTITY, version: BUSINESS_IDENTITY_VERSION, gstinValid: isValidGstin(BUSINESS_IDENTITY.gstin) },
      pendingVerification: BUSINESS_IDENTITY_PENDING_VERIFICATION,
      retiredGstins: [...RETIRED_GSTINS],
    };
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('settings:read') @Get('admin/settings') list() { return this.settings.listSettings(); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('settings:write') @Post('admin/settings') upsert(@Body() body: Record<string, unknown>) { return this.settings.upsertSetting(body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('settings:write') @Post('admin/feature-flags') upsertFlag(@Body() body: Record<string, unknown>) { return this.settings.upsertFlag(body); }
}
