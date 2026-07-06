import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, RequirePermissions } from '../../common/decorators';
import { AuditService } from './audit.service';

@ApiTags('audit')
@ApiBearerAuth()
@AdminOnly()
@Controller('admin/audit-logs')
export class AuditController {
  constructor(private readonly audit: AuditService) {}
  @RequirePermissions('audit:read') @Get() list(@Query('page') page?: number) { return this.audit.list(page); }
}
