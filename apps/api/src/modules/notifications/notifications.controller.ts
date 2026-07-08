import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { AdminOnly, RequirePermissions } from '../../common/decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { NotificationsService } from './notifications.service';

@ApiTags('notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list(
    @CurrentUser() user: JwtPayload,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('type') type?: string,
    @Query('search') search?: string,
  ) {
    return this.notifications.list(user.sub, {
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
      type,
      search,
    });
  }

  @Get('unread-count')
  unreadCount(@CurrentUser() user: JwtPayload) {
    return this.notifications.unreadCount(user.sub);
  }

  @Get('stream')
  async stream(@CurrentUser() user: JwtPayload, @Res() res: Response) {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const send = async () => {
      const state = await this.notifications.streamState(user.sub);
      res.write(`data: ${JSON.stringify(state)}\n\n`);
    };

    await send();
    const timer = setInterval(send, 15000);
    res.on('close', () => clearInterval(timer));
  }

  @Patch('read-all')
  markAllRead(@CurrentUser() user: JwtPayload) {
    return this.notifications.markAllRead(user.sub);
  }

  @Delete()
  deleteAll(@CurrentUser() user: JwtPayload) {
    return this.notifications.deleteAll(user.sub);
  }

  @Patch(':id/read')
  markRead(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.notifications.markRead(user.sub, id);
  }

  @Delete(':id')
  deleteOne(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.notifications.deleteOne(user.sub, id);
  }

  @AdminOnly()
  @RequirePermissions('notifications:write')
  @Post('admin/broadcast')
  broadcast(@Body() body: { title: string; message: string; type: string; linkUrl?: string }) {
    return this.notifications.broadcast(body);
  }
}

@ApiTags('admin-notifications')
@ApiBearerAuth()
@AdminOnly()
@Controller('admin/notifications')
export class AdminNotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @RequirePermissions('notifications:write')
  @Get()
  list(@Query('q') q?: string, @Query('limit') limit?: string) {
    return this.notifications.listBroadcasts({
      q,
      limit: limit ? Number(limit) : 50,
    });
  }

  @RequirePermissions('notifications:write')
  @Post('broadcast')
  broadcast(@Body() body: { title: string; message: string; type: string; linkUrl?: string }) {
    return this.notifications.broadcast(body);
  }
}
