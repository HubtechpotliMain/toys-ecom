import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, Public, RequirePermissions } from '../../common/decorators';
import { CatalogService } from './catalog.service';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';

@ApiTags('catalog')
@Controller()
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Public() @Get('categories') listCategories() { return this.catalog.listCategories(); }
  @Public() @Get('brands') listBrands() { return this.catalog.listBrands(); }
  @Public() @Get('products') listProducts(@Query() q: PaginationQueryDto & { category?: string; brand?: string; minPrice?: number; maxPrice?: number; sort?: string }) {
    return this.catalog.listProducts(q);
  }
  @Public() @Get('products/:slugOrId') getProduct(@Param('slugOrId') slugOrId: string) { return this.catalog.getProduct(slugOrId); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Post('admin/categories') createCategory(@Body() body: Record<string, unknown>) { return this.catalog.createCategory(body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Patch('admin/categories/:id') updateCategory(@Param('id') id: string, @Body() body: Record<string, unknown>) { return this.catalog.updateCategory(id, body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Delete('admin/categories/:id') deleteCategory(@Param('id') id: string) { return this.catalog.deleteCategory(id); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Post('admin/brands') createBrand(@Body() body: Record<string, unknown>) { return this.catalog.createBrand(body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Patch('admin/brands/:id') updateBrand(@Param('id') id: string, @Body() body: Record<string, unknown>) { return this.catalog.updateBrand(id, body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Delete('admin/brands/:id') deleteBrand(@Param('id') id: string) { return this.catalog.deleteBrand(id); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Post('admin/products') createProduct(@Body() body: Record<string, unknown>) { return this.catalog.createProduct(body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Patch('admin/products/:id') updateProduct(@Param('id') id: string, @Body() body: Record<string, unknown>) { return this.catalog.updateProduct(id, body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Delete('admin/products/:id') deleteProduct(@Param('id') id: string) { return this.catalog.deleteProduct(id); }
}
