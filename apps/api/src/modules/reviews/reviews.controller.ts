import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, Public, RequirePermissions } from '../../common/decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import type { CreateReviewInput } from '@repo/types';
import { ReviewsService } from './reviews.service';
import { IsArray, IsBoolean, IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';
import { clampLimit, clampPage } from '../../common/utils/clamp-limit';

class CreateReviewDto {
  @IsUUID() productId!: string;
  @IsInt() @Min(1) @Max(5) rating!: number;
  @IsOptional() @IsString() title?: string;
  @IsString() comment!: string;
  @IsOptional() @IsArray() @IsString({ each: true }) imageUrls?: string[];
  @IsOptional() @IsBoolean() isAnonymous?: boolean;
}

class UpdateReviewDto {
  @IsOptional() @IsInt() @Min(1) @Max(5) rating?: number;
  @IsOptional() @IsString() title?: string;
  @IsOptional() @IsString() comment?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) imageUrls?: string[];
}

class VoteDto { @IsBoolean() helpful!: boolean; }
class ReportDto { @IsString() reason!: string; }
class ModerateDto { @IsString() status!: 'approved' | 'rejected'; }

@ApiTags('reviews')
@Controller()
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Public()
  @Get('products/:productId/reviews')
  list(
    @Param('productId') productId: string,
    @CurrentUser() user: JwtPayload | undefined,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('sort') sort?: 'newest' | 'oldest' | 'helpful' | 'rating_desc' | 'rating_asc',
    @Query('rating') rating?: string,
    @Query('verified') verified?: string,
    @Query('withPhotos') withPhotos?: string,
    @Query('search') search?: string,
  ) {
    return this.reviews.listByProduct(productId, {
      page: clampPage(page),
      limit: clampLimit(limit, 20, 50),
      sort,
      rating: rating ? Number(rating) : undefined,
      verified: verified === 'true',
      withPhotos: withPhotos === 'true',
      search,
    }, user?.sub);
  }

  @Public()
  @Get('reviews/featured')
  featured(@Query('limit') limit?: string) {
    return this.reviews.listFeatured(clampLimit(limit, 6, 24));
  }

  @ApiBearerAuth()
  @Get('reviews/me')
  mine(@CurrentUser() user: JwtPayload) {
    return this.reviews.listMine(user.sub);
  }

  @ApiBearerAuth()
  @Post('reviews')
  create(@CurrentUser() user: JwtPayload, @Body() dto: CreateReviewDto) {
    return this.reviews.create(user.sub, dto as CreateReviewInput);
  }

  @ApiBearerAuth()
  @Patch('reviews/:id')
  update(@CurrentUser() user: JwtPayload, @Param('id') id: string, @Body() dto: UpdateReviewDto) {
    return this.reviews.update(user.sub, id, dto);
  }

  @ApiBearerAuth()
  @Delete('reviews/:id')
  remove(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.reviews.delete(user.sub, id);
  }

  @ApiBearerAuth()
  @Post('reviews/:id/vote')
  vote(@CurrentUser() user: JwtPayload, @Param('id') id: string, @Body() dto: VoteDto) {
    return this.reviews.vote(user.sub, id, dto.helpful);
  }

  @ApiBearerAuth()
  @Post('reviews/:id/report')
  report(@CurrentUser() user: JwtPayload, @Param('id') id: string, @Body() dto: ReportDto) {
    return this.reviews.report(user.sub, id, dto.reason);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('reviews:write')
  @Get('admin/reviews/pending')
  pending() { return this.reviews.listPending(); }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('reviews:write')
  @Patch('admin/reviews/:id')
  moderate(@Param('id') id: string, @Body() dto: ModerateDto) {
    return this.reviews.moderate(id, dto.status);
  }
}
