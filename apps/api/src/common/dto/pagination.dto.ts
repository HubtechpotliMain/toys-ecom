import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class PaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @IsOptional()
  @IsString()
  cursor?: string;

  @IsOptional()
  @IsString()
  q?: string;
}

/** Category (and similar) PLP query — pagination + product sort. */
export class CategoryProductsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['newest', 'popular', 'price_asc', 'price_desc'])
  sort?: 'newest' | 'popular' | 'price_asc' | 'price_desc';
}

export class IdParamDto {
  @IsString()
  id!: string;
}
