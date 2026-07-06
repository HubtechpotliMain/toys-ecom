import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, Public, RequirePermissions } from '../../common/decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { ReviewsService } from './reviews.service';
import { IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';

class CreateReviewDto { @IsUUID() productId!: string; @IsInt() @Min(1) @Max(5) rating!: number; @IsOptional() @IsString() title?: string; @IsString() comment!: string; }
class ModerateDto { @IsString() status!: 'approved' | 'rejected'; }

@ApiTags('reviews')
@Controller()
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Public() @Get('products/:productId/reviews') list(@Param('productId') productId: string) { return this.reviews.listByProduct(productId); }
  @ApiBearerAuth() @Post('reviews') create(@CurrentUser() user: JwtPayload, @Body() dto: CreateReviewDto) { return this.reviews.create(user.sub, dto); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('reviews:write') @Get('admin/reviews/pending') pending() { return this.reviews.listPending(); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('reviews:write') @Patch('admin/reviews/:id') moderate(@Param('id') id: string, @Body() dto: ModerateDto) { return this.reviews.moderate(id, dto.status); }
}
