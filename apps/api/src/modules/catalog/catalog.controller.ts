import { Body, Controller, Delete, Get, Header, Headers, HttpCode, Param, Patch, Post, Put, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, Public, RequirePermissions } from '../../common/decorators';
import { CurrentUser, GuestId } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { CatalogService } from './catalog.service';
import {
  AdminProductsQueryDto,
  CategoryProductsQueryDto,
  ProductsQueryDto,
} from '../../common/dto/pagination.dto';
import { clampLimit } from '../../common/utils/clamp-limit';
import { isLikelyBot } from '../../common/utils/is-likely-bot';
import { GOOGLE_PRODUCT_CATEGORY_MAP } from './google-product-taxonomy';

/** Admin collection pickers (product wizard) request up to this many rows. */
const ADMIN_COLLECTIONS_LIST_MAX = 200;

@ApiTags('catalog')
@Controller()
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  // Registered before 'categories/:slug' would be irrelevant here since this
  // lives under a distinct top-level path — kept out of /categories/* so it
  // can never collide with the :slug param route.
  @Public() @Get('catalog/google-product-taxonomy') @Header('Cache-Control', 'public, max-age=3600, s-maxage=86400')
  getGoogleProductTaxonomy() { return GOOGLE_PRODUCT_CATEGORY_MAP; }

  @Public() @Get('categories/tree') @Header('Cache-Control', 'public, max-age=60, s-maxage=300')
  listCategoryTree(@Query('slugs') slugs?: string) { 
    return this.catalog.listCategoryTree(slugs?.split(',').map(s => s.trim()).filter(Boolean)); 
  }

  @Public() @Get('categories') @Header('Cache-Control', 'public, max-age=60, s-maxage=300')
  listCategories(@Query('slugs') slugs?: string) {
    return this.catalog.listCategories(slugs?.split(',').map(s => s.trim()).filter(Boolean));
  }
  @Public() @Get('categories/:slug') @Header('Cache-Control', 'public, max-age=60, s-maxage=300')
  getCategory(@Param('slug') slug: string, @Query() q: CategoryProductsQueryDto) {
    return this.catalog.getCategory(slug, q);
  }
  @Public() @Get('brands') @Header('Cache-Control', 'public, max-age=60, s-maxage=300')
  listBrands() { return this.catalog.listBrands(); }
  @Public() @Get('brands/:slug') @Header('Cache-Control', 'public, max-age=60, s-maxage=300')
  getBrand(@Param('slug') slug: string) { return this.catalog.getBrand(slug); }
  @Public() @Get('collections') @Header('Cache-Control', 'public, max-age=60, s-maxage=300')
  listCollections() { return this.catalog.listCollections(200); }
  @Public() @Get('collections/:slug') @Header('Cache-Control', 'public, max-age=60, s-maxage=300')
  getCollection(
    @Param('slug') slug: string,
    // The storefront has always sent `limit`/`sort` on this route; they were
    // dropped here, so every collection page got the same 20 curated rows in
    // curated order and its sort control could not do anything.
    @Query('limit') limit?: string,
    @Query('sort') sort?: string,
  ) {
    return this.catalog.getCollection(slug, {
      limit: clampLimit(limit, 20, 60),
      sort: sort || undefined,
    });
  }
  @Public() @Get('products') @Header('Cache-Control', 'public, max-age=30, s-maxage=120')
  listProducts(@Query() q: ProductsQueryDto) {
    return this.catalog.listProducts(q);
  }
  @Public() @Get('products/:slugOrId') async getProduct(
    @Res({ passthrough: true }) res: Response,
    @Param('slugOrId') slugOrId: string,
    @CurrentUser() user?: JwtPayload,
    @GuestId() guestId?: string,
  ) {
    const result = await this.catalog.getProduct(slugOrId, user?.sub, guestId);
    // This was the only public catalog GET with no Cache-Control at all, while
    // the listing beside it already sets s-maxage. The response is only
    // personalised by `recentlyViewed`, so an anonymous request — every crawler
    // and every first-time visitor, i.e. the SEO-critical path — is fully
    // shareable and can be served from the CDN. A request carrying an identity
    // gets a private, short-lived entry instead, so one shopper's
    // recently-viewed can never be handed to another.
    res.setHeader(
      'Cache-Control',
      user?.sub || guestId
        ? 'private, max-age=30'
        : 'public, max-age=30, s-maxage=300, stale-while-revalidate=60',
    );
    res.setHeader('Vary', 'Authorization, X-Guest-Id');
    return result;
  }

  /**
   * Page-view beacon from the storefront browser. Product pages are served
   * from cache, so the page render itself can no longer be the thing that
   * counts a view. Known crawlers are ignored. Always 204: a counter must
   * never surface an error to a shopper.
   */
  @Public() @Post('products/:slugOrId/view') @HttpCode(204)
  async recordProductView(
    @Param('slugOrId') slugOrId: string,
    @Headers('user-agent') userAgent?: string,
    @CurrentUser() user?: JwtPayload,
    @GuestId() guestId?: string,
  ): Promise<void> {
    if (isLikelyBot(userAgent)) return;
    await this.catalog.recordProductView(slugOrId, user?.sub, guestId).catch(() => undefined);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:read')
  @Get('admin/categories') adminListCategories(
    @Query() q: { q?: string; limit?: string; parentId?: string },
  ) {
    return this.catalog.listAdminCategories({
      q: q.q,
      limit: q.limit ? Number(q.limit) : 100,
      parentId: q.parentId,
    });
  }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:read')
  @Get('admin/categories/options') adminCategoryOptions(
    @Query('q') q?: string,
    @Query('limit') limit?: string,
  ) {
    return this.catalog.listAdminCategoryOptions({ q, limit: limit ? Number(limit) : 25 });
  }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Put('admin/categories/reorder') reorderCategories(@Body() body: unknown) {
    return this.catalog.reorderCategories(body);
  }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:read')
  @Get('admin/categories/:id') adminGetCategory(@Param('id') id: string) {
    return this.catalog.getAdminCategory(id);
  }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Post('admin/categories') createCategory(@Body() body: Record<string, unknown>) { return this.catalog.createCategory(body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Patch('admin/categories/:id') updateCategory(@Param('id') id: string, @Body() body: Record<string, unknown>) { return this.catalog.updateCategory(id, body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Put('admin/categories/:id') putCategory(@Param('id') id: string, @Body() body: Record<string, unknown>) { return this.catalog.updateCategory(id, body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Delete('admin/categories/:id') deleteCategory(@Param('id') id: string) { return this.catalog.deleteCategory(id); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Post('admin/categories/:id/subcategories') createSubcategory(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.catalog.createSubcategory(id, body);
  }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Patch('admin/subcategories/:id') updateSubcategory(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.catalog.updateSubcategory(id, body);
  }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Delete('admin/subcategories/:id') deleteSubcategory(@Param('id') id: string) {
    return this.catalog.deleteSubcategory(id);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:read')
  @Get('admin/brands') adminListBrands(@Query('q') q?: string) {
    return this.catalog.adminListBrands(q);
  }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:read')
  @Get('admin/brands/:id') adminGetBrand(@Param('id') id: string) {
    return this.catalog.getBrandAdmin(id);
  }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Post('admin/brands') createBrand(@Body() body: unknown) {
    return this.catalog.createBrand(body);
  }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Put('admin/brands/reorder') reorderBrands(@Body() body: unknown) {
    return this.catalog.reorderBrands(body);
  }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Patch('admin/brands/:id') updateBrand(@Param('id') id: string, @Body() body: unknown) {
    return this.catalog.updateBrand(id, body);
  }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Put('admin/brands/:id') putBrand(@Param('id') id: string, @Body() body: unknown) {
    return this.catalog.updateBrand(id, body);
  }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Delete('admin/brands/:id') deleteBrand(@Param('id') id: string) {
    return this.catalog.deleteBrand(id);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:read')
  @Get('admin/products') adminListProducts(@Query() q: AdminProductsQueryDto) {
    return this.catalog.adminListProducts(q);
  }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:read')
  @Get('admin/products/:id') adminGetProduct(@Param('id') id: string) { return this.catalog.getAdminProduct(id); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Post('admin/products') createProduct(@Body() body: Record<string, unknown>) { return this.catalog.createProduct(body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Patch('admin/products/:id') updateProduct(@Param('id') id: string, @Body() body: Record<string, unknown>) { return this.catalog.updateProduct(id, body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Put('admin/products/:id') putProduct(@Param('id') id: string, @Body() body: Record<string, unknown>) { return this.catalog.updateProduct(id, body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Delete('admin/products/:id') deleteProduct(@Param('id') id: string) { return this.catalog.deleteProduct(id); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:read')
  @Get('admin/products/:id/variants') listVariants(@Param('id') id: string) { return this.catalog.listProductVariants(id); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Post('admin/products/:id/variants') createVariant(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    return this.catalog.createProductVariant(id, body);
  }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Patch('admin/products/:id/variants/:variantId') updateVariant(
    @Param('id') id: string,
    @Param('variantId') variantId: string,
    @Body() body: Record<string, unknown>,
  ) { return this.catalog.updateProductVariant(id, variantId, body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Delete('admin/products/:id/variants/:variantId') deleteVariant(
    @Param('id') id: string,
    @Param('variantId') variantId: string,
  ) { return this.catalog.deleteProductVariant(id, variantId); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:read')
  @Get('admin/products/:id/images') listImages(@Param('id') id: string) { return this.catalog.listProductImages(id); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Post('admin/products/:id/images') addImages(
    @Param('id') id: string,
    @Body() body: { images: Array<{ url: string; alt?: string | null; variantId?: string | null; sortOrder?: number }> },
  ) { return this.catalog.addProductImages(id, body.images ?? []); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Delete('admin/products/:id/images/:imageId') deleteImage(
    @Param('id') id: string,
    @Param('imageId') imageId: string,
  ) { return this.catalog.deleteProductImage(id, imageId); }

  /**
   * Admin collection list for pickers / CMS.
   *
   * Deliberately does **not** use `PaginationQueryDto`: that DTO's `@Max(100)`
   * rejected `?limit=200` from the product wizard with HTTP 400, and the
   * admin then crashed while hydrating search keywords. Match admin categories
   * — raw query + `clampLimit` — so pickers can load a full catalog page
   * without unbounded OFFSET abuse.
   */
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:read')
  @Get('admin/collections') adminListCollections(
    @Query('q') q?: string,
    @Query('limit') limit?: string,
  ) {
    return this.catalog.listAllCollections({
      q,
      limit: clampLimit(limit, 50, ADMIN_COLLECTIONS_LIST_MAX),
    });
  }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Post('admin/collections') createCollection(@Body() body: Record<string, unknown>) { return this.catalog.createCollection(body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Patch('admin/collections/:id') patchCollection(@Param('id') id: string, @Body() body: Record<string, unknown>) { return this.catalog.updateCollection(id, body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Put('admin/collections/:id') updateCollection(@Param('id') id: string, @Body() body: Record<string, unknown>) { return this.catalog.updateCollection(id, body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Delete('admin/collections/:id') deleteCollection(@Param('id') id: string) { return this.catalog.deleteCollection(id); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Get('admin/collections/:id/products') listCollectionProducts(@Param('id') id: string) {
    return this.catalog.listCollectionProducts(id);
  }
  @Post('admin/collections/:id/products') setCollectionProducts(
    @Param('id') id: string,
    @Body() body: { products: Array<{ productId: string; sortOrder: number }> },
  ) { return this.catalog.setCollectionProducts(id, body.products ?? []); }
}
