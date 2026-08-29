import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, Public, RequirePermissions } from '../../common/decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { SupportService } from './support.service';
import { IsEmail, IsString } from 'class-validator';

class CreateTicketDto { @IsEmail() email!: string; @IsString() subject!: string; @IsString() message!: string; }

@ApiTags('support')
@Controller('support')
export class SupportController {
  constructor(private readonly support: SupportService) {}

  @Public() @Post('tickets') create(@Body() dto: CreateTicketDto, @CurrentUser() user?: JwtPayload) {
    return this.support.createTicket({ ...dto, userId: user?.sub });
  }

  @ApiBearerAuth() @Get('tickets') myTickets(@CurrentUser() user: JwtPayload) { return this.support.listUserTickets(user.sub); }
  @ApiBearerAuth() @Get('tickets/:id') get(@Param('id') id: string, @CurrentUser() user: JwtPayload) { return this.support.getTicket(id, user.sub); }
  @ApiBearerAuth() @Post('tickets/:id/messages') reply(@Param('id') id: string, @CurrentUser() user: JwtPayload, @Body() body: { message: string }) {
    return this.support.reply(id, 'user', user.sub, body.message);
  }

  @AdminOnly() @RequirePermissions('support:read') @Get('admin/tickets') listAll() { return this.support.listAll(); }
  @AdminOnly() @RequirePermissions('support:write') @Patch('admin/tickets/:id') update(@Param('id') id: string, @Body() body: { status: string }) { return this.support.updateStatus(id, body.status); }
}

@ApiTags('admin-support')
@ApiBearerAuth()
@AdminOnly()
@Controller('admin/support')
export class AdminSupportController {
  constructor(private readonly support: SupportService) {}

  @RequirePermissions('support:read')
  @Get('tickets')
  list(@Query('q') q?: string) {
    return this.support.listAllAdmin(q);
  }

  @RequirePermissions('support:write')
  @Patch('tickets/:id')
  update(@Param('id') id: string, @Body() body: { status: string }) {
    return this.support.updateStatus(id, body.status);
  }
}
