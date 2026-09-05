import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { AdminOnly, RequirePermissions } from '../../common/decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { NotificationsService } from './notifications.service';
import { DeviceTokensService } from './device-tokens.service';
import { IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

class RegisterDeviceDto {
  /** Expo push token, e.g. ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx] */
  @IsString()
  @Matches(/^Expo(?:nent)?PushToken\[[A-Za-z0-9_-]{10,}\]$/, { message: 'expoPushToken must be an Expo push token' })
  expoPushToken!: string;

  @IsIn(['ios', 'android'])
  platform!: 'ios' | 'android';

  @IsOptional() @IsString() @MaxLength(128) deviceId?: string;
  @IsOptional() @IsString() @MaxLength(32) appVersion?: string;
  @IsOptional() @IsString() @MaxLength(16) locale?: string;
}

@ApiTags('notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(
    private readonly notifications: NotificationsService,
    private readonly devices: DeviceTokensService,
  ) {}

  // ── Push delivery targets (mobile) ───────────────────────────────────────
  // Declared before the ':id' routes so "devices" is never parsed as an id.

  @Post('devices')
  registerDevice(@CurrentUser() user: JwtPayload, @Body() dto: RegisterDeviceDto) {
    return this.devices.register(user.sub, dto);
  }

  @Delete('devices/:token')
  unregisterDevice(@CurrentUser() user: JwtPayload, @Param('token') token: string) {
    return this.devices.unregister(user.sub, token);
  }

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
    // `no-transform` is both the standard "do not re-encode this" signal to
    // intermediaries and the explicit opt-out our compression filter checks.
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    // Railway's edge and most nginx-family proxies buffer responses by default,
    // which defeats SSE just as thoroughly as the old compression middleware did.
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    // Tells the browser's EventSource how long to wait before reconnecting.
    // Without it the default is implementation-defined and typically 3s, which
    // is needlessly aggressive for a 15s poll.
    res.write('retry: 15000\n\n');

    let closed = false;

    const send = async () => {
      if (closed) return;
      try {
        const state = await this.notifications.streamState(user.sub);
        if (closed) return;
        // `write` can still return false under backpressure; for a payload this
        // small that only means the socket is congested, and the next tick will
        // carry fresh state anyway, so there is nothing useful to await here.
        res.write(`event: state\ndata: ${JSON.stringify(state)}\n\n`);
      } catch {
        // A transient database error must not kill the stream or surface as an
        // unhandled rejection inside the interval. Emit a comment line as a
        // keepalive so the connection (and any proxy idle timer) stays alive,
        // and let the next tick retry.
        if (!closed) res.write(': keepalive\n\n');
      }
    };

    await send();
    const timer = setInterval(() => void send(), 15_000);

    const cleanup = () => {
      if (closed) return;
      closed = true;
      clearInterval(timer);
    };
    // 'close' fires when the client disconnects; 'error' covers a broken socket
    // that never emits 'close'. Both must clear the timer or it leaks for the
    // lifetime of the process.
    res.on('close', cleanup);
    res.on('error', cleanup);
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
