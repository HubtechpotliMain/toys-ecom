import { Controller, Get, Param, Patch, Post, Body } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, RequirePermissions } from '../../common/decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { NotificationsService } from './notifications.service';

@ApiTags('notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get() list(@CurrentUser() user: JwtPayload) { return this.notifications.list(user.sub); }
  @Patch(':id/read') markRead(@CurrentUser() user: JwtPayload, @Param('id') id: string) { return this.notifications.markRead(user.sub, id); }

  @AdminOnly() @RequirePermissions('notifications:write') @Post('admin/broadcast')
  broadcast(@Body() body: { title: string; message: string; type: string; linkUrl?: string }) { return this.notifications.broadcast(body); }
}
