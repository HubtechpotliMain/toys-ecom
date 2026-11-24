import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AdminOnly,
  OptionalAuth,
  Public,
  RequirePermissions,
} from '../../common/decorators';
import { CurrentUser, GuestId, BrandId } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { CxService } from './cx.service';
import { parseBatchItems, runBatch } from './recommendations-batch';
import type { Response } from 'express';
import {
  IsArray,
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

class TrackBrowseDto {
  @IsString() entityType!: string;
  @IsString() entityId!: string;
  @IsOptional() @IsString() entitySlug?: string;
  @IsOptional() @IsString() label?: string;
  @IsOptional() metadata?: Record<string, unknown>;
}

class TrackSearchDto {
  @IsString() @MaxLength(500) query!: string;
  @IsOptional() @IsNumber() resultCount?: number;
}

class GiftFinderDto {
  @IsOptional() @IsString() age?: string;
  @IsOptional() @IsString() gender?: string;
  @IsOptional() @IsString() budget?: string;
  @IsOptional() @IsString() occasion?: string;
  @IsOptional() @IsString() interests?: string;
  @IsOptional() @IsString() learningGoals?: string;
  @IsOptional() @IsString() notes?: string;
}

class AssistantDto {
  @IsString() message!: string;
  @IsOptional() @IsString() context?: string;
  @IsOptional() @IsString() intent?: string;
}

class RecClickDto {
  @IsString() block!: string;
  @IsUUID() productId!: string;
  @IsOptional() @IsNumber() position?: number;
  @IsOptional() @IsString() surface?: string;
}

class CompareAddDto {
  @IsUUID() productId!: string;
}

class SavedFilterDto {
  @IsString() name!: string;
  filterPayload!: Record<string, unknown>;
  @IsOptional() @IsBoolean() isDefault?: boolean;
}

class TrackEventDto {
  @IsString() eventType!: string;
  @IsOptional() @IsString() sessionId?: string;
  @IsOptional() payload?: Record<string, unknown>;
}

class ProfilePatchDto {
  @IsOptional() @IsArray() preferredCategoryIds?: string[];
  @IsOptional() @IsArray() preferredBrandIds?: string[];
  @IsOptional() @IsArray() ageGroups?: string[];
  @IsOptional() @IsArray() favoriteThemes?: string[];
  @IsOptional() @IsString() priceMin?: string;
  @IsOptional() @IsString() priceMax?: string;
  @IsOptional() @IsString() language?: string;
  @IsOptional() @IsString() currency?: string;
  @IsOptional() @IsString() region?: string;
  @IsOptional() @IsBoolean() consentPersonalization?: boolean;
  @IsOptional() @IsBoolean() consentAnalytics?: boolean;
  @IsOptional() @IsBoolean() consentMarketing?: boolean;
}

@ApiTags('cx')
@Controller()
export class CxController {
  constructor(private readonly cx: CxService) {}

  // ─── Profile ───────────────────────────────────────────────────────────────

  @Public()
  @OptionalAuth()
  @Get('cx/profile')
  @ApiOperation({ summary: 'Get CX customer profile' })
  profile(@CurrentUser() user?: JwtPayload, @GuestId() guestId?: string) {
    return this.cx.getProfile(user?.sub, guestId);
  }

  @Public()
  @OptionalAuth()
  @Patch('cx/profile')
  updateProfile(
    @Body() dto: ProfilePatchDto,
    @CurrentUser() user?: JwtPayload,
    @GuestId() guestId?: string,
  ) {
    return this.cx.updateProfile({ userId: user?.sub, guestId }, dto);
  }

  // ─── Preferences ───────────────────────────────────────────────────────────

  @ApiBearerAuth()
  @Get('cx/preferences')
  preferences(@CurrentUser() user: JwtPayload) {
    return this.cx.getPreferences(user.sub);
  }

  @ApiBearerAuth()
  @Patch('cx/preferences')
  updatePreferences(@CurrentUser() user: JwtPayload, @Body() body: Record<string, unknown>) {
    return this.cx.updatePreferences(user.sub, body);
  }

  // ─── Recommendations ───────────────────────────────────────────────────────

  /**
   * Several strategies in one request (see recommendations-batch.ts): one
   * HTTP round trip, one throttle check and one guest lookup instead of five.
   */
  @Public()
  @OptionalAuth()
  @Get('cx/recommendations/batch')
  @ApiOperation({ summary: 'Several recommendation strategies in one request' })
  async recommendationsBatch(
    @Query('items') items?: string,
    @Query('productId') productId?: string,
    @CurrentUser() user?: JwtPayload,
    @GuestId() guestId?: string,
    @BrandId() brandId?: string,
  ) {
    const parsed = parseBatchItems(items);
    if (parsed.length === 0) throw new BadRequestException('items must list strategy:limit pairs');
    return {
      results: await runBatch(parsed, (item) =>
        this.cx.getRecommendations(item.strategy, {
          productId,
          userId: user?.sub,
          guestId,
          brandId,
          limit: item.limit,
        }),
      ),
    };
  }

  @Public()
  @OptionalAuth()
  @Get('cx/recommendations')
  recommendations(
    @Query('strategy') strategy = 'trending',
    @Query('productId') productId?: string,
    @Query('limit') limit?: string,
    @Query('searchQuery') searchQuery?: string,
    @CurrentUser() user?: JwtPayload,
    @GuestId() guestId?: string,
    @BrandId() brandId?: string,
  ) {
    return this.cx.getRecommendations(strategy, {
      productId,
      userId: user?.sub,
      guestId,
      brandId,
      limit: limit ? Number(limit) : 8,
      searchQuery,
    });
  }

  @Public()
  @OptionalAuth()
  @Post('cx/recommendations/click')
  recClick(
    @Body() dto: RecClickDto,
    @CurrentUser() user?: JwtPayload,
    @GuestId() guestId?: string,
    @BrandId() brandId?: string,
  ) {
    return this.cx.trackRecommendationClick({
      ...dto,
      userId: user?.sub,
      guestId,
      brandId,
    });
  }

  // ─── Wishlist (composed) ───────────────────────────────────────────────────

  @ApiBearerAuth()
  @Get('cx/wishlist')
  wishlist(@CurrentUser() user: JwtPayload) {
    return this.cx.listWishlist(user.sub);
  }

  @ApiBearerAuth()
  @Post('cx/wishlist/items')
  addWishlist(@CurrentUser() user: JwtPayload, @Body() body: { variantId: string }) {
    return this.cx.addWishlist(user.sub, body.variantId);
  }

  @ApiBearerAuth()
  @Delete('cx/wishlist/items/:id')
  removeWishlist(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.cx.removeWishlist(user.sub, id);
  }

  @ApiBearerAuth()
  @Post('cx/wishlist/items/:id/move-to-cart')
  moveWishlist(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.cx.moveWishlistToCart(user.sub, id);
  }

  // ─── Compare ───────────────────────────────────────────────────────────────

  @Public()
  @OptionalAuth()
  @Get('cx/compare')
  compare(@CurrentUser() user?: JwtPayload, @GuestId() guestId?: string) {
    return this.cx.listCompare(user?.sub, guestId);
  }

  @Public()
  @OptionalAuth()
  @Post('cx/compare/items')
  addCompare(
    @Body() dto: CompareAddDto,
    @CurrentUser() user?: JwtPayload,
    @GuestId() guestId?: string,
  ) {
    return this.cx.addCompare(dto.productId, user?.sub, guestId);
  }

  @Public()
  @OptionalAuth()
  @Delete('cx/compare/items/:productId')
  removeCompare(
    @Param('productId') productId: string,
    @CurrentUser() user?: JwtPayload,
    @GuestId() guestId?: string,
  ) {
    return this.cx.removeCompare(productId, user?.sub, guestId);
  }

  @Public()
  @OptionalAuth()
  @Post('cx/compare/clear')
  clearCompare(@CurrentUser() user?: JwtPayload, @GuestId() guestId?: string) {
    return this.cx.clearCompare(user?.sub, guestId);
  }

  @Public()
  @OptionalAuth()
  @Get('cx/compare/export')
  exportCompare(@CurrentUser() user?: JwtPayload, @GuestId() guestId?: string) {
    return this.cx.exportCompare(user?.sub, guestId);
  }

  // ─── Recent / browsing ─────────────────────────────────────────────────────

  @Public()
  @OptionalAuth()
  @Get('cx/recent')
  recent(
    @Query('entityType') entityType?: string,
    @Query('limit') limit?: string,
    @CurrentUser() user?: JwtPayload,
    @GuestId() guestId?: string,
  ) {
    return this.cx.listRecent({
      userId: user?.sub,
      guestId,
      entityType,
      limit: limit ? Number(limit) : 50,
    });
  }

  @Public()
  @OptionalAuth()
  @Post('cx/recent')
  trackRecent(
    @Body() dto: TrackBrowseDto,
    @CurrentUser() user?: JwtPayload,
    @GuestId() guestId?: string,
  ) {
    return this.cx.trackBrowse(dto.entityType, dto.entityId, {
      userId: user?.sub,
      guestId,
      entitySlug: dto.entitySlug,
      label: dto.label,
      metadata: dto.metadata,
    });
  }

  @Public()
  @OptionalAuth()
  @Get('cx/recent/searches')
  recentSearches(
    @Query('limit') limit?: string,
    @CurrentUser() user?: JwtPayload,
    @GuestId() guestId?: string,
  ) {
    return this.cx.listSearches({
      userId: user?.sub,
      guestId,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Public()
  @OptionalAuth()
  @Post('cx/recent/searches')
  trackSearch(
    @Body() dto: TrackSearchDto,
    @CurrentUser() user?: JwtPayload,
    @GuestId() guestId?: string,
  ) {
    return this.cx.trackSearch(dto.query, {
      userId: user?.sub,
      guestId,
      resultCount: dto.resultCount,
    });
  }

  // ─── Homepage + smart collections ──────────────────────────────────────────

  @Public()
  @OptionalAuth()
  @Get('cx/homepage')
  @Header('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300')
  @Header('Vary', 'Authorization, X-Guest-Id, X-Brand-Id')
  async homepage(
    @CurrentUser() user?: JwtPayload,
    @GuestId() guestId?: string,
    @BrandId() brandId?: string,
    @Res({ passthrough: true }) res?: Response,
  ) {
    const data = await this.cx.getHomepage({ userId: user?.sub, guestId, brandId });
    // Segment-aware edge cache key hint for CDN
    res?.setHeader('X-CX-Cache-Segment', brandId ?? (user?.sub ? 'user' : guestId ? 'guest' : 'anon'));
    return data;
  }

  @Public()
  @Get('cx/smart-collections')
  smartCollections() {
    return this.cx.listSmartCollections();
  }

  @Public()
  @OptionalAuth()
  @Get('cx/smart-collections/:slug')
  smartCollection(
    @Param('slug') slug: string,
    @Query('limit') limit?: string,
    @CurrentUser() user?: JwtPayload,
    @GuestId() guestId?: string,
  ) {
    return this.cx.getSmartCollection(slug, {
      userId: user?.sub,
      guestId,
      limit: limit ? Number(limit) : 12,
    });
  }

  // ─── Gift finder + assistant ───────────────────────────────────────────────

  @Public()
  @OptionalAuth()
  @Post('cx/gift-finder')
  giftFinder(
    @Body() dto: GiftFinderDto,
    @CurrentUser() user?: JwtPayload,
    @GuestId() guestId?: string,
  ) {
    return this.cx.recommendGifts(dto, { userId: user?.sub, guestId });
  }

  @Public()
  @OptionalAuth()
  @Post('cx/assistant')
  assistant(
    @Body() dto: AssistantDto,
    @CurrentUser() user?: JwtPayload,
    @GuestId() guestId?: string,
  ) {
    return this.cx.assistantChat(dto.message, {
      userId: user?.sub,
      guestId,
      context: dto.context,
      intent: dto.intent as never,
    });
  }

  // ─── Loyalty experience ────────────────────────────────────────────────────

  @ApiBearerAuth()
  @Get('cx/loyalty')
  loyalty(@CurrentUser() user: JwtPayload) {
    return this.cx.loyaltyExperience(user.sub);
  }

  // ─── Saved filters ─────────────────────────────────────────────────────────

  @ApiBearerAuth()
  @Get('cx/filters')
  filters(@CurrentUser() user: JwtPayload) {
    return this.cx.listSavedFilters(user.sub);
  }

  @ApiBearerAuth()
  @Post('cx/filters')
  createFilter(@CurrentUser() user: JwtPayload, @Body() dto: SavedFilterDto) {
    return this.cx.createSavedFilter(user.sub, dto.name, dto.filterPayload, dto.isDefault);
  }

  @ApiBearerAuth()
  @Delete('cx/filters/:id')
  deleteFilter(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.cx.deleteSavedFilter(user.sub, id);
  }

  // ─── Event ingest ──────────────────────────────────────────────────────────

  @Public()
  @OptionalAuth()
  @Post('cx/events')
  trackEvent(
    @Body() dto: TrackEventDto,
    @CurrentUser() user?: JwtPayload,
    @GuestId() guestId?: string,
  ) {
    return this.cx.trackEvent({
      eventType: dto.eventType,
      userId: user?.sub,
      guestId,
      sessionId: dto.sessionId,
      payload: dto.payload,
    });
  }

  // ─── Analytics (customer-facing summary + admin) ───────────────────────────

  @Public()
  @OptionalAuth()
  @Get('cx/analytics')
  @ApiOperation({ summary: 'CX recommendation analytics summary' })
  analytics(@Query('days') days?: string) {
    return this.cx.getAnalytics(days ? Number(days) : 30);
  }

  // ─── Admin ─────────────────────────────────────────────────────────────────

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('cx:read')
  @Get('admin/cx/overview')
  adminOverview(@Query('days') days?: string) {
    return this.cx.getOverview(days ? Number(days) : 30);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('cx:read')
  @Get('admin/cx/analytics')
  adminAnalytics(@Query('days') days?: string) {
    return this.cx.getAnalytics(days ? Number(days) : 30);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('cx:read')
  @Get('admin/cx/events')
  adminEvents(@Query('limit') limit?: string, @Query('eventType') eventType?: string) {
    return this.cx.listEvents(limit ? Number(limit) : 50, eventType);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('cx:read')
  @Get('admin/cx/rules')
  adminRules() {
    return this.cx.listRules();
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('cx:write')
  @Post('admin/cx/rules')
  upsertRule(@Body() body: Record<string, unknown>) {
    return this.cx.upsertRule({
      slug: String(body.slug),
      name: String(body.name),
      ruleType: String(body.ruleType),
      priority: typeof body.priority === 'number' ? body.priority : undefined,
      isActive: typeof body.isActive === 'boolean' ? body.isActive : undefined,
      conditions: (body.conditions as Record<string, unknown>) ?? {},
      actions: (body.actions as Record<string, unknown>) ?? {},
    });
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('cx:read')
  @Get('admin/cx/smart-collections')
  adminSmartCollections() {
    return this.cx.listSmartCollections();
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('cx:read')
  @Get('admin/cx/gift-finder')
  adminGiftFinder(@Query('days') days?: string) {
    return this.cx.getAnalytics(days ? Number(days) : 30);
  }
}
