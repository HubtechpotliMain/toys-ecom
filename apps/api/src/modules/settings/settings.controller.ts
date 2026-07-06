import { Body, Controller, Get, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, Public, RequirePermissions } from '../../common/decorators';
import { SettingsService } from './settings.service';

@ApiTags('settings')
@Controller()
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Public() @Get('settings/public') publicSettings() { return this.settings.getPublicSettings(); }
  @Public() @Get('feature-flags') flags() { return this.settings.getFeatureFlags(); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('settings:read') @Get('admin/settings') list() { return this.settings.listSettings(); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('settings:write') @Post('admin/settings') upsert(@Body() body: Record<string, unknown>) { return this.settings.upsertSetting(body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('settings:write') @Post('admin/feature-flags') upsertFlag(@Body() body: Record<string, unknown>) { return this.settings.upsertFlag(body); }
}
