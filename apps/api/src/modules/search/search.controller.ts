import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Header,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AdminOnly, OptionalAuth, Public, RequirePermissions } from '../../common/decorators';
import { ClientPlatform, CurrentUser, GuestId } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { SearchService } from './search.service';
import { IsBoolean, IsNumber, IsOptional, IsString, Matches } from 'class-validator';
import { Type } from 'class-transformer';
import type { SearchFilters, SearchSort } from './search.constants';
import { clampLimit } from '../../common/utils/clamp-limit';

class SearchQueryDto {
  @IsString()
  q!: string;

  @IsOptional() @IsString()
  categoryId?: string;

  @IsOptional() @IsString()
  brandId?: string;

  @IsOptional() @IsString()
  brand?: string;

  @IsOptional() @Type(() => Number) @IsNumber()
  minPrice?: number;

  @IsOptional() @Type(() => Number) @IsNumber()
  maxPrice?: number;

  @IsOptional() @Type(() => Number) @IsNumber()
  ageMin?: number;

  @IsOptional() @Type(() => Number) @IsNumber()
  ageMax?: number;

  /** Age band slug, same `?age=` param the /products page uses. */
  @IsOptional() @IsString() @Matches(/^[a-z0-9-]{1,50}$/)
  age?: string;

  @IsOptional() @Type(() => Number) @IsNumber()
  minRating?: number;

  @IsOptional() @IsBoolean()
  @Type(() => Boolean)
  inStock?: boolean;

  @IsOptional() @IsString()
  sort?: SearchSort;

  @IsOptional() @Type(() => Number) @IsNumber()
  limit?: number;

  @IsOptional() @Type(() => Number) @IsNumber()
  offset?: number;
}

class SuggestionsQueryDto {
  @IsString()
  q!: string;

  @IsOptional() @Type(() => Number) @IsNumber()
  limit?: number;
}

@ApiTags('search')
@Controller()
export class SearchController {
  constructor(private readonly search: SearchService) {}

  // ─── Public Search APIs ────────────────────────────────────────────────────

  @Public()
  @OptionalAuth()
  @Get('search')
  @Header('Cache-Control', 'public, max-age=30, s-maxage=60')
  @ApiOperation({ summary: 'Full search across products, categories, brands, collections, blogs' })
  query(
    @Query() dto: SearchQueryDto,
    @CurrentUser() user?: JwtPayload,
    @GuestId() guestId?: string,
    @ClientPlatform() platform?: 'web' | 'ios' | 'android',
  ) {
    const filters: SearchFilters = {
      categoryId: dto.categoryId,
      brandId: dto.brandId,
      brandSlug: dto.brand,
      minPrice: dto.minPrice,
      maxPrice: dto.maxPrice,
      ageMin: dto.ageMin,
      ageMax: dto.ageMax,
      ageSlug: dto.age,
      minRating: dto.minRating,
      inStock: dto.inStock,
      sort: dto.sort,
    };
    return this.search.search(dto.q, filters, dto.limit ?? 20, dto.offset ?? 0, {
      userId: user?.sub,
      guestId,
      source: platform ?? 'web',
    });
  }

  @Public()
  @Get('search/suggestions')
  @ApiOperation({ summary: 'Instant search suggestions' })
  suggestions(@Query() dto: SuggestionsQueryDto) {
    return this.search.suggestions(dto.q, dto.limit ?? 8);
  }

  @Public()
  @Get('search/trending')
  @ApiOperation({ summary: 'Trending search queries' })
  async trending(@Query('limit') limit = '10') {
    const rows = await this.search.getTrending(clampLimit(limit, 10, 50));
    return { trending: rows.map((r) => r.query) };
  }

  @Public()
  @Post('search/click')
  @ApiOperation({ summary: 'Track search result click for analytics' })
  trackClick(@Body() body: { query: string }) {
    return this.search.trackClick(body.query);
  }

  @Public()
  @Get('search/health')
  @ApiOperation({ summary: 'Meilisearch health check' })
  health() {
    return this.search.getHealth();
  }

  // ─── Admin: Index Management ─────────────────────────────────────────────────

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('search:write')
  @Post('admin/search/reindex')
  @ApiOperation({ summary: 'Reindex all search indexes' })
  reindexAll() {
    return this.search.reindexAll();
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('search:write')
  @Post('admin/search/reindex/:indexName')
  @ApiOperation({ summary: 'Reindex a specific index' })
  reindexIndex(@Param('indexName') indexName: string) {
    return this.search.reindexIndex(indexName);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('search:read')
  @Get('admin/search/index-status')
  @ApiOperation({ summary: 'Get Meilisearch index stats' })
  indexStatus() {
    return this.search.getIndexStatus();
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('search:read')
  @Get('admin/search/jobs')
  @ApiOperation({ summary: 'List recent index jobs' })
  indexJobs() {
    return this.search.listIndexJobs();
  }

  // ─── Admin: Analytics ────────────────────────────────────────────────────────

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('search:read')
  @Get('admin/search/analytics')
  @ApiOperation({ summary: 'Search analytics dashboard data' })
  analytics() {
    return this.search.getAnalyticsDashboard();
  }

  // ─── Admin: Synonyms ─────────────────────────────────────────────────────────

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('search:write')
  @Get('admin/search/synonyms')
  listSynonyms() {
    return this.search.listSynonyms();
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('search:write')
  @Post('admin/search/synonyms')
  upsertSynonym(@Body() body: { term: string; synonyms: string[] }) {
    return this.search.upsertSynonym(body.term, body.synonyms);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('search:write')
  @Delete('admin/search/synonyms/:id')
  deleteSynonym(@Param('id') id: string) {
    return this.search.deleteSynonym(id);
  }

  // ─── Admin: Stop Words ───────────────────────────────────────────────────────

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('search:write')
  @Get('admin/search/stop-words')
  listStopWords() {
    return this.search.listStopWords();
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('search:write')
  @Post('admin/search/stop-words')
  addStopWord(@Body() body: { word: string }) {
    return this.search.addStopWord(body.word);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('search:write')
  @Delete('admin/search/stop-words/:id')
  deleteStopWord(@Param('id') id: string) {
    return this.search.deleteStopWord(id);
  }

  // ─── Admin: Ranking Rules ────────────────────────────────────────────────────

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('search:write')
  @Get('admin/search/rules')
  listRules() {
    return this.search.listRules();
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('search:write')
  @Post('admin/search/rules')
  createRule(@Body() body: Record<string, unknown>) {
    return this.search.createRule(body);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('search:write')
  @Patch('admin/search/rules/:id')
  updateRule(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    return this.search.updateRule(id, body);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('search:write')
  @Delete('admin/search/rules/:id')
  deleteRule(@Param('id') id: string) {
    return this.search.deleteRule(id);
  }
}
