import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators';
import { CurrentUser, GuestId } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import type { RecommendationBlock } from '@repo/types';
import { RECOMMENDATION_BLOCKS } from '@repo/types';
import { RecommendationsService } from './recommendations.service';
import { clampLimit } from '../../common/utils/clamp-limit';

@ApiTags('recommendations')
@Controller('recommendations')
export class RecommendationsController {
  constructor(private readonly recommendations: RecommendationsService) {}

  @Public()
  @Get(':block')
  getBlock(
    @Param('block') block: RecommendationBlock,
    @Query('productId') productId?: string,
    @Query('limit') limit?: number,
    @CurrentUser() user?: JwtPayload,
    @GuestId() guestId?: string,
  ) {
    if (!RECOMMENDATION_BLOCKS.includes(block)) {
      return { block, products: [] };
    }
    return this.recommendations.getBlock(block, {
      productId,
      userId: user?.sub,
      guestId,
      limit: clampLimit(limit, 8, 24),
    });
  }
}
