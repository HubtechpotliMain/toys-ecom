import { Type } from 'class-transformer';
import { IsIn, IsInt, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';

export class PaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  // Capped because `?page=100000&limit=100` is OFFSET 9,999,900 — Postgres
  // materialises and discards ten million rows, and sorts them first when no
  // ordering index applies. Beyond this depth, callers want search or a cursor.
  @Max(1000)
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

/** Category PLP query — pagination + sort + discovery facets. */
export class CategoryProductsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['newest', 'popular', 'price_asc', 'price_desc'])
  sort?: 'newest' | 'popular' | 'price_asc' | 'price_desc';

  @IsOptional()
  @IsString()
  brand?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minPrice?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  maxPrice?: number;

  @IsOptional()
  @IsString()
  age?: string;

  @IsOptional()
  @IsIn(['10', '20', '30', '40', '40plus'])
  discount?: string;

  @IsOptional()
  @Type(() => Boolean)
  inStock?: boolean;

  @IsOptional()
  @IsString()
  subcategory?: string;
}

export class IdParamDto {
  @IsString()
  id!: string;
}
