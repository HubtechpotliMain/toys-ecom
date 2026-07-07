import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, Public, RequirePermissions } from '../../common/decorators';
import { SeoService } from './seo.service';

@ApiTags('seo')
@Controller()
export class SeoController {
  constructor(private readonly seo: SeoService) {}

  @Public() @Get('seo/metadata') metadata(@Query('path') path: string) { return this.seo.getMetadata(path); }
  @Public() @Get('seo/redirect') redirect(@Query('from') from: string) { return this.seo.resolveRedirect(from); }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('seo:read')
  @Get('admin/seo/metadata')
  adminMetadata(@Query('path') path: string) { return this.seo.getMetadata(path); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('seo:write') @Post('admin/seo/metadata') upsert(@Body() body: Record<string, unknown>) { return this.seo.upsertMetadata(body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('seo:read') @Get('admin/seo/redirects') listRedirects() { return this.seo.listRedirects(); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('seo:write') @Post('admin/seo/redirects') createRedirect(@Body() body: Record<string, unknown>) { return this.seo.createRedirect(body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('seo:write') @Patch('admin/seo/redirects/:id') updateRedirect(@Param('id') id: string, @Body() body: Record<string, unknown>) { return this.seo.updateRedirect(id, body); }
}
