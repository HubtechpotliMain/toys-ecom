import { Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, Public, RequirePermissions } from '../../common/decorators';
import { SearchService } from './search.service';
import { IsNumber, IsOptional, IsString } from 'class-validator';
import { Type } from 'class-transformer';

class SearchQueryDto {
  @IsString()
  q!: string;
  @IsOptional()
  @IsString()
  categoryId?: string;
  @IsOptional()
  limit?: number;
}

@ApiTags('search')
@Controller()
export class SearchController {
  constructor(private readonly search: SearchService) {}

  @Public() @Get('search') query(@Query() dto: SearchQueryDto) {
    return this.search.search(dto.q, { categoryId: dto.categoryId }, dto.limit ?? 20);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('search:write')
  @Post('admin/search/reindex') reindex() { return this.search.reindexAll(); }
}
