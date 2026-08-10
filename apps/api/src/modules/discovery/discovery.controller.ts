import { Body, Controller, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, Public, RequirePermissions } from '../../common/decorators';
import { DiscoveryService } from './discovery.service';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { IsOptional, IsString } from 'class-validator';

class DiscoveryQueryDto {
  @IsOptional()
  @IsString()
  type?: string;
}

@ApiTags('discovery')
@Controller()
export class DiscoveryController {
  constructor(private readonly discovery: DiscoveryService) {}

  @Public()
  @Get('discovery')
  getNav(@Query() q: DiscoveryQueryDto) {
    return this.discovery.getNavTree(q.type);
  }

  @Public()
  @Get('discovery/:type')
  listByType(@Param('type') type: string) {
    return this.discovery.listByType(type);
  }

  @Public()
  @Get('discovery/:type/:slug/products')
  getProducts(
    @Param('type') type: string,
    @Param('slug') slug: string,
    @Query() q: PaginationQueryDto & { sort?: string; brand?: string; minPrice?: number; maxPrice?: number },
  ) {
    return this.discovery.getProducts(type, slug, q);
  }

  @Public()
  @Get('discovery/:type/:slug')
  getLanding(
    @Param('type') type: string,
    @Param('slug') slug: string,
    @Query() q: PaginationQueryDto,
  ) {
    return this.discovery.getLanding(type, slug, q.page ?? 1, q.limit ?? 20);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('catalog:read')
  @Get('admin/discovery-dimensions')
  adminList(@Query() q: DiscoveryQueryDto) {
    return this.discovery.listDimensionsAdmin(q.type);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('catalog:write')
  @Post('admin/discovery-dimensions')
  adminCreate(@Body() body: Record<string, unknown>) {
    return this.discovery.createDimension(body);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('catalog:write')
  @Patch('admin/discovery-dimensions/:id')
  adminUpdate(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    return this.discovery.updateDimension(id, body);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('catalog:write')
  @Post('admin/discovery-dimensions/:id/products')
  adminSetProducts(
    @Param('id') id: string,
    @Body() body: { products: Array<{ productId: string; sortOrder: number }> },
  ) {
    return this.discovery.setDimensionProducts(id, body.products ?? []);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('catalog:read')
  @Get('admin/discovery-dimensions/product/:productId/memberships')
  getProductMemberships(@Param('productId') productId: string) {
    return this.discovery.getProductMemberships(productId);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @RequirePermissions('catalog:write')
  @Put('admin/discovery-dimensions/product/:productId/memberships')
  setProductMemberships(
    @Param('productId') productId: string,
    @Body() body: { dimensionIds: string[] },
  ) {
    return this.discovery.setProductMemberships(productId, body.dimensionIds ?? []);
  }
}
