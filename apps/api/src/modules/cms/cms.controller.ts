import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, Public, RequirePermissions } from '../../common/decorators';
import { CmsService } from './cms.service';

@ApiTags('cms')
@Controller()
export class CmsController {
  constructor(private readonly cms: CmsService) {}

  @Public() @Get('homepage') homepage() { return this.cms.getHomepageData(); }
  @Public() @Get('homepage/categories') homepageCategories() { return this.cms.getShopByCategory(); }
  @Public() @Get('blogs') blogs() { return this.cms.listBlogs(); }
  @Public() @Get('blogs/:slug') blog(@Param('slug') slug: string) { return this.cms.getBlog(slug); }
  @Public() @Get('faqs') faqs() { return this.cms.listFaqs(); }
  @Public() @Post('contact') contact(@Body() body: Record<string, unknown>) { return this.cms.submitContact(body); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read') @Get('admin/homepage') adminHomepage() {
    return this.cms.getAdminHomepage();
  }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write') @Put('admin/homepage') updateHomepage(@Body() body: Record<string, unknown>) {
    return this.cms.replaceHomepageSections(body);
  }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read') @Get('admin/homepage/categories') adminHomepageCategories() {
    return this.cms.getAdminShopByCategory();
  }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write') @Put('admin/homepage/categories') updateHomepageCategories(@Body() body: unknown) {
    return this.cms.replaceShopByCategory(body);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read') @Get('admin/banners') adminBanners(@Query('q') q?: string) {
    return this.cms.listAllBanners(q);
  }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write') @Post('admin/banners') createBanner(@Body() body: Record<string, unknown>) { return this.cms.createBanner(body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write') @Patch('admin/banners/:id') updateBanner(@Param('id') id: string, @Body() body: Record<string, unknown>) { return this.cms.updateBanner(id, body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write') @Delete('admin/banners/:id') deleteBanner(@Param('id') id: string) { return this.cms.deleteBanner(id); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read') @Get('admin/blogs') adminBlogs(@Query('q') q?: string) {
    return this.cms.listAllBlogs(q);
  }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write') @Post('admin/blogs') createBlog(@Body() body: Record<string, unknown>) { return this.cms.createBlog(body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write') @Patch('admin/blogs/:id') updateBlog(@Param('id') id: string, @Body() body: Record<string, unknown>) { return this.cms.updateBlog(id, body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write') @Delete('admin/blogs/:id') deleteBlog(@Param('id') id: string) { return this.cms.deleteBlog(id); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read') @Get('admin/contacts') contacts() { return this.cms.listContacts(); }
}
