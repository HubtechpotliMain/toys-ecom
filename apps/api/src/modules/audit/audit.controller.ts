import { Controller, Get, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { AdminOnly, RequirePermissions } from '../../common/decorators';
import { AuditService } from './audit.service';

@ApiTags('audit')
@ApiBearerAuth()
@AdminOnly()
@Controller('admin/audit-logs')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @RequirePermissions('audit:read')
  @Get()
  list(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('q') q?: string,
    @Query('module') module?: string,
    @Query('action') action?: string,
    @Query('entityType') entityType?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.audit.list({
      page: Number(page ?? 1),
      limit: Number(limit ?? 50),
      q,
      module,
      action,
      entityType,
      from,
      to,
    });
  }

  @RequirePermissions('audit:read')
  @Get('export')
  async export(
    @Res() res: Response,
    @Query('q') q?: string,
    @Query('module') module?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const csv = await this.audit.exportCsv({ q, module, from, to });
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="audit-logs.csv"');
    res.send(csv);
  }
}
