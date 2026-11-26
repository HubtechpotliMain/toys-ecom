import { Controller, Get, Query, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { OptionalAuth, Public } from '../../../common/decorators';
import { CurrentUser, GuestId } from '../../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../../common/decorators/current-user.decorator';
import { HomeFeedService } from './home-feed.service';

@ApiTags('cx')
@Controller()
export class HomeFeedController {
  constructor(private readonly feed: HomeFeedService) {}

  /**
   * `cursor`: what the previous page returned as `nextCursor` (validated; a
   * malformed one is a 400). `limit`: 1-48, default 24. `personal=1`: sent
   * by the storefront only when the shopper has consented to
   * personalisation; without it the feed is the one everybody gets. Nothing
   * about the shopper travels in the URL: who they are comes from the
   * session or the guest id header, as on every other request.
   */
  @Public()
  @OptionalAuth()
  @Get('feed/home')
  @ApiOperation({ summary: 'The home feed: every product once, in pages' })
  async home(
    @Res({ passthrough: true }) res: Response,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
    @Query('personal') personal?: string,
    @CurrentUser() user?: JwtPayload,
    @GuestId() guestId?: string,
  ) {
    const wantsPersonal = personal === '1';
    const page = await this.feed.getPage({
      cursor: cursor === undefined || cursor === '' ? undefined : cursor,
      limit,
      personal: wantsPersonal,
      userId: user?.sub,
      guestId,
    });
    // The shared feed is the same for everyone and may be cached by anything
    // on the way. A request that asked for a personal one never is, whether
    // or not this shopper had enough history to get one.
    res.setHeader('Cache-Control', wantsPersonal ? 'private, no-store' : 'public, max-age=60, s-maxage=60');
    return page;
  }
}
