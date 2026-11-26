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
  Res,
  HttpCode,
} from '@nestjs/common';
import type { Response } from 'express';
import { flagValue } from '../../common/utils/feature-flags';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AdminOnly, OptionalAuth, Public, RequirePermissions } from '../../common/decorators';
import { ClientPlatform, CurrentUser, GuestId } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { SearchService, MAX_PAGE_SIZE } from './search.service';
import { SearchAutocompleteService } from './engines/search-autocomplete.service';
import { SEARCH_EVENT_TYPES, type SearchEventType } from './engines/search-analytics.service';
import {
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import type { SearchFilters, SearchSort } from './search.constants';
import { clampLimit } from '../../common/utils/clamp-limit';

const SORTS: SearchSort[] = ['relevance', 'popularity', 'newest', 'price_asc', 'price_desc', 'rating', 'trending', 'discount'];

/** `?inStock=true|1` → true; anything else → undefined. (`Boolean('false')` is true.) */
const toFlag = ({ value }: { value: unknown }) =>
  value === true || value === 'true' || value === '1' ? true : undefined;

class SearchQueryDto {
  // Generous on input (pasted product titles), normalised to 100 chars server-side.
  @IsString() @MaxLength(200)
  q!: string;

  @IsOptional() @IsUUID()
  categoryId?: string;

  /** Category OR subcategory slug — the results page's category facet. */
  @IsOptional() @IsString() @Matches(/^[a-z0-9-]{1,100}$/)
  category?: string;

  @IsOptional() @IsUUID()
  brandId?: string;

  @IsOptional() @IsString() @Matches(/^[a-z0-9-]{1,100}$/)
  brand?: string;

  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(10_000_000)
  minPrice?: number;

  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(10_000_000)
  maxPrice?: number;

  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(240)
  ageMin?: number;

  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(240)
  ageMax?: number;

  /** Age band slug, same `?age=` param the /products page uses. */
  @IsOptional() @IsString() @Matches(/^[a-z0-9-]{1,50}$/)
  age?: string;

  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(5)
  minRating?: number;

  @IsOptional() @Transform(toFlag)
  inStock?: boolean;

  @IsOptional() @IsIn(SORTS)
  sort?: SearchSort;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(MAX_PAGE_SIZE)
  limit?: number;

  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(2000)
  offset?: number;

  /** 1-based; an alternative to offset for page-numbered UIs. */
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200)
  page?: number;

  /** "Search instead for <original>" — never auto-correct this query. */
  @IsOptional() @Transform(toFlag)
  exact?: boolean;
}

class AutocompleteQueryDto {
  @IsString() @MaxLength(200)
  q!: string;
}

class SuggestionsQueryDto {
  @IsString() @MaxLength(200)
  q!: string;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(20)
  limit?: number;
}

class SearchClickDto {
  @IsString() @MaxLength(200)
  query!: string;

  @IsOptional() @IsUUID()
  productId?: string;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(2000)
  position?: number;
}

class SearchEventDto extends SearchClickDto {
  @IsIn(SEARCH_EVENT_TYPES as unknown as string[])
  type!: SearchEventType;

  @IsOptional() @IsIn(['autocomplete', 'results'])
  surface?: string;

  @IsOptional() @IsIn(['product', 'query', 'category', 'brand', 'recent', 'trending', 'correction'])
  suggestionType?: string;
}

/**
 * While the Hinglish pipeline is rolled out to a PERCENTAGE of visitors, the
 * answer to the same URL depends on who asks (the `X-Guest-Id` header), so a
 * shared cache must not hand one visitor's variant to another. Fully on or
 * fully off, every visitor gets the same answer and it may be shared again.
 */
export function searchCacheControl(env: Record<string, string | undefined> = process.env): string {
  return typeof flagValue('SEARCH_HINGLISH_V2', env) === 'number'
    ? 'private, max-age=30'
    : 'public, max-age=30, s-maxage=60';
}

@ApiTags('search')
@Controller()
export class SearchController {
  constructor(
    private readonly search: SearchService,
    private readonly autocompleteService: SearchAutocompleteService,
  ) {}

  // ─── Public Search APIs ────────────────────────────────────────────────────

  @Public()
  @OptionalAuth()
  @Get('search')
  @ApiOperation({ summary: 'Product search with spelling correction, facets and pagination' })
  query(
    @Query() dto: SearchQueryDto,
    @Res({ passthrough: true }) res: Response,
    @CurrentUser() user?: JwtPayload,
    @GuestId() guestId?: string,
    @ClientPlatform() platform?: 'web' | 'ios' | 'android',
  ) {
    res.setHeader('Cache-Control', searchCacheControl());
    const filters: SearchFilters = {
      categoryId: dto.categoryId,
      categorySlug: dto.category,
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
    const limit = dto.limit ?? 20;
    const offset = dto.page ? (dto.page - 1) * limit : dto.offset ?? 0;
    return this.search.search(dto.q, filters, limit, offset, {
      userId: user?.sub,
      guestId,
      source: platform ?? 'web',
      exact: dto.exact === true,
    });
  }

  /**
   * Search-as-you-type for the header dropdown. Not logged as a search.
   * Throttled per client well above human typing speed (a debounced field
   * fires a few requests a second at most) but below a scraper's.
   */
  @Public()
  @Throttle({ default: { ttl: 60_000, limit: 120 } })
  @Get('search/autocomplete')
  @ApiOperation({ summary: 'Instant suggestions: products, categories, brands, query completions' })
  autocomplete(
    @Query() dto: AutocompleteQueryDto,
    @Res({ passthrough: true }) res: Response,
    @GuestId() guestId?: string,
  ) {
    res.setHeader('Cache-Control', searchCacheControl());
    return this.autocompleteService.autocomplete(dto.q, { visitorId: guestId });
  }

  @Public()
  @Get('search/suggestions')
  @ApiOperation({ summary: 'Instant search suggestions (legacy contract, used by the mobile app)' })
  suggestions(@Query() dto: SuggestionsQueryDto) {
    return this.autocompleteService.legacySuggestions(dto.q, dto.limit ?? 8);
  }

  @Public()
  @Get('search/trending')
  @Header('Cache-Control', 'public, max-age=300, s-maxage=600')
  @ApiOperation({ summary: 'Trending search queries' })
  async trending(@Query('limit') limit = '10') {
    const rows = await this.search.getTrending(clampLimit(limit, 10, 50));
    return { trending: rows.map((r) => r.query) };
  }

  @Public()
  @OptionalAuth()
  @Throttle({ default: { ttl: 60_000, limit: 60 } })
  @HttpCode(202)
  @Post('search/click')
  @ApiOperation({ summary: 'Track search result click for analytics' })
  trackClick(@Body() body: SearchClickDto, @CurrentUser() user?: JwtPayload) {
    return this.search.trackClick(body.query, { productId: body.productId, position: body.position, userId: user?.sub });
  }

  @Public()
  @OptionalAuth()
  @Throttle({ default: { ttl: 60_000, limit: 60 } })
  @HttpCode(202)
  @Post('search/events')
  @ApiOperation({ summary: 'Search funnel event: suggestion selected, correction accepted, add to cart, purchase' })
  trackEvent(@Body() body: SearchEventDto, @CurrentUser() user?: JwtPayload) {
    return this.search.trackEvent({ ...body, userId: user?.sub });
  }

  @Public()
  @Get('search/health')
  @ApiOperation({ summary: 'Search engine health (no internal error detail)' })
  async health() {
    const h = await this.search.getHealth();
    return { ok: h.ok, status: h.status, ready: h.ready ?? false, latencyMs: h.latencyMs };
  }

  // ─── Admin: Index Management ─────────────────────────────────────────────────

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('search:write')
  @Post('admin/search/reindex')
  @ApiOperation({ summary: 'Rebuild all search indexes (products via zero-downtime swap)' })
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
  @Get('admin/search/health')
  @ApiOperation({ summary: 'Engine health with readiness, document count and circuit state' })
  adminHealth() {
    return this.search.getHealth();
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
  @ApiOperation({ summary: 'Search analytics: volume, zero results, CTR, conversion, latency' })
  analytics(@Query('days') days?: string) {
    return this.search.getAnalyticsDashboard(days ? Number(days) : 30);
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
