import { Body, Controller, Delete, Get, Header, Headers, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AdminOnly, OptionalAuth, Public, RequirePermissions } from '../../common/decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { CmsService } from './cms.service';
import { BannerSlotsService } from './banner-slots.service';
import { ContentSectionsService } from './content-sections.service';
import { MediaVariantsLookupService } from './media-variants-lookup.service';

@ApiTags('cms')
@Controller()
export class CmsController {
  constructor(
    private readonly cms: CmsService,
    private readonly bannerSlots: BannerSlotsService,
    private readonly contentSections: ContentSectionsService,
    private readonly mediaVariants: MediaVariantsLookupService,
  ) {}

  // ─── Public (legacy + experience) ──────────────────────────────────────────

  // Identical for every visitor and rebuilt from ~35 queries, yet this
  // controller had no Cache-Control anywhere. The listing routes in
  // CatalogController already set s-maxage; these are no less shareable.
  @Public() @Get('homepage') @Header('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=120') async homepage() { return this.mediaVariants.withVariants(await this.cms.getHomepageData()); }
  @Public() @Get('homepage/categories') @Header('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=120') async homepageCategories() { return this.mediaVariants.withVariants(await this.cms.getShopByCategory()); }
  @Public() @Get('homepage/header-category-navigation') @Header('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=120') headerCategoryNavigation() { return this.cms.getHeaderCategoryNavigation(); }
  @Public() @Get('homepage/trusted-brands') @Header('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=120') homepageTrustedBrands() { return this.cms.getTrustedBrands(); }
  @Public() @Get('homepage/choose-your-adventure') @Header('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=120') async homepageAdventure() { return this.mediaVariants.withVariants(await this.cms.getChooseYourAdventure()); }
  @Public() @Get('homepage/announcement-bar') publicAnnouncementBar() { return this.cms.listPublicAnnouncementItems(); }

  @Public()
  @OptionalAuth()
  @Get('homepage/banners')
  @ApiOperation({ summary: 'Active homepage banner slots grouped by position' })
  async homepageBanners(
    @CurrentUser() user: JwtPayload | undefined,
    @Headers('cf-ipcountry') country?: string,
    @Query('device') device?: 'desktop' | 'tablet' | 'mobile',
  ) {
    return this.mediaVariants.withVariants(
      await this.bannerSlots.getHomepageBanners({
        isLoggedIn: Boolean(user?.sub),
        country: country && country !== 'XX' ? country : null,
        device,
      }),
    );
  }

  @Public()
  @Post('banners/items/:itemId/impression')
  trackBannerImpression(
    @Param('itemId') itemId: string,
    @Body() body: { path?: string; sessionId?: string },
    @CurrentUser() user?: JwtPayload,
  ) {
    return this.bannerSlots.trackImpression(itemId, {
      path: body?.path,
      sessionId: body?.sessionId,
      userId: user?.sub,
    });
  }

  @Public()
  @Post('banners/items/:itemId/click')
  trackBannerClick(
    @Param('itemId') itemId: string,
    @Body() body: { path?: string; sessionId?: string },
    @CurrentUser() user?: JwtPayload,
  ) {
    return this.bannerSlots.trackClick(itemId, {
      path: body?.path,
      sessionId: body?.sessionId,
      userId: user?.sub,
    });
  }
  @Public() @Get('blogs') blogs() { return this.cms.listBlogs(); }
  @Public() @Get('blogs/:slug') blog(@Param('slug') slug: string) { return this.cms.getBlog(slug); }
  @Public() @Get('faqs') faqs() { return this.cms.listFaqs(); }
  @Public() @Post('contact') contact(@Body() body: Record<string, unknown>) { return this.cms.submitContact(body); }

  @Public()
  @Get('cms/policies')
  @ApiOperation({ summary: 'List active policies (public)' })
  publicPolicies() {
    return this.cms.listPublicPolicies();
  }

  @Public()
  @Get('cms/policies/:slug')
  @ApiOperation({ summary: 'Get active policy by slug (public)' })
  publicPolicy(@Param('slug') slug: string) {
    return this.cms.getPublishedPolicy(slug);
  }

  @Public()
  @Get('cms/pages')
  @ApiOperation({ summary: 'List published CMS pages' })
  publicPages(@Query('type') type?: string) {
    return this.cms.listCmsPages({ pageType: type, status: 'published', limit: 100 });
  }

  @Public()
  @Get('cms/pages/:slug')
  @ApiOperation({ summary: 'Get published page by slug' })
  publicPage(
    @Param('slug') slug: string,
    @Query('locale') locale?: string,
    @Query('segments') segments?: string,
    @Query('device') device?: 'desktop' | 'tablet' | 'mobile',
  ) {
    return this.cms.getPublishedPage(slug, {
      locale,
      segments: segments ? segments.split(',').map((s) => s.trim()).filter(Boolean) : undefined,
      device,
    });
  }

  @Public()
  @Get('cms/homepage')
  @ApiOperation({ summary: 'CMS-driven homepage blocks when published' })
  cmsHomepage(
    @Query('segments') segments?: string,
    @Query('device') device?: 'desktop' | 'tablet' | 'mobile',
  ) {
    return this.cms.getCmsHomepage({
      segmentSlugs: segments ? segments.split(',').map((s) => s.trim()).filter(Boolean) : undefined,
      device,
    });
  }

  @Public()
  @Get('cms/preview/:token')
  previewByToken(
    @Param('token') token: string,
    @Query('segments') segments?: string,
    @Query('device') device?: 'desktop' | 'tablet' | 'mobile',
  ) {
    return this.cms.resolvePreview(token, {
      segmentSlugs: segments ? segments.split(',').map((s) => s.trim()).filter(Boolean) : undefined,
      device,
    });
  }

  @Public()
  @Post('cms/events')
  trackEvent(@Body() body: Record<string, unknown>) {
    return this.cms.trackContentEvent(body);
  }

  @Public()
  @Get('cms/navigation/:location')
  navigation(@Param('location') location: string) {
    return this.cms.getNavigation(location);
  }

  @Public()
  @Get('cms/site-chrome')
  @ApiOperation({ summary: 'Public footer & site chrome config' })
  siteChrome() {
    return this.cms.getSiteChrome();
  }

  @Public()
  @Get('cms/widgets/active')
  activeWidgets() {
    return this.cms.listActiveWidgets();
  }

  @Public()
  @Get('cms/components')
  publicComponents() {
    return this.cms.listComponents();
  }

  @Public()
  @Post('cms/newsletter')
  newsletter(@Body() body: { email: string }) {
    return this.cms.subscribeNewsletter(body.email);
  }

  // ─── Admin legacy ──────────────────────────────────────────────────────────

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
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read') @Get('admin/homepage/header-category-navigation') adminHeaderCategoryNavigation() {
    return this.cms.getAdminHeaderCategoryNavigation();
  }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write') @Put('admin/homepage/header-category-navigation') updateHeaderCategoryNavigation(@Body() body: unknown) {
    return this.cms.replaceHeaderCategoryNavigation(body);
  }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read') @Get('admin/homepage/trusted-brands') adminTrustedBrands() {
    return this.cms.getAdminTrustedBrands();
  }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write') @Put('admin/homepage/trusted-brands') updateTrustedBrands(@Body() body: unknown) {
    return this.cms.replaceTrustedBrands(body);
  }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read') @Get('admin/homepage/choose-your-adventure') adminAdventure() {
    return this.cms.getAdminChooseYourAdventure();
  }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write') @Put('admin/homepage/choose-your-adventure') updateAdventure(@Body() body: unknown) {
    return this.cms.replaceChooseYourAdventure(body);
  }

  // ─── Admin Announcement Bar ────────────────────────────────────────────────

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read')
  @Get('admin/homepage/announcement-bar')
  adminAnnouncementBar() { return this.cms.listAdminAnnouncementItems(); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Post('admin/homepage/announcement-bar')
  createAnnouncementItem(@Body() body: Record<string, unknown>) {
    return this.cms.createAnnouncementItem(body);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Patch('admin/homepage/announcement-bar/:id')
  updateAnnouncementItem(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    return this.cms.updateAnnouncementItem(id, body);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Delete('admin/homepage/announcement-bar/:id')
  deleteAnnouncementItem(@Param('id') id: string) {
    return this.cms.deleteAnnouncementItem(id);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Put('admin/homepage/announcement-bar/reorder')
  reorderAnnouncementItems(@Body() body: Record<string, unknown>) {
    // Validated in the service (zod) — same as create/update above.
    return this.cms.reorderAnnouncementItems(body);
  }

  // ──────────────────────────────────────────────────────────────────────────

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read') @Get('admin/banners') adminBanners(@Query('q') q?: string) {
    return this.cms.listAllBanners(q);
  }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write') @Post('admin/banners') createBanner(@Body() body: Record<string, unknown>) { return this.cms.createBanner(body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write') @Patch('admin/banners/:id') updateBanner(@Param('id') id: string, @Body() body: Record<string, unknown>) { return this.cms.updateBanner(id, body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write') @Delete('admin/banners/:id') deleteBanner(@Param('id') id: string) { return this.cms.deleteBanner(id); }

  // ─── Admin Banner Slots ────────────────────────────────────────────────────

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read')
  @Get('admin/banner-slots')
  listBannerSlots(@Query('q') q?: string) {
    return this.bannerSlots.listSlots(q);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read')
  @Get('admin/banner-slots/:id')
  getBannerSlot(@Param('id') id: string) {
    return this.bannerSlots.getSlot(id);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Post('admin/banner-slots')
  createBannerSlot(@Body() body: unknown) {
    return this.bannerSlots.createSlot(body);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Patch('admin/banner-slots/:id')
  updateBannerSlot(@Param('id') id: string, @Body() body: unknown) {
    return this.bannerSlots.updateSlot(id, body);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Delete('admin/banner-slots/:id')
  deleteBannerSlot(@Param('id') id: string) {
    return this.bannerSlots.deleteSlot(id);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Post('admin/banner-slots/:id/duplicate')
  duplicateBannerSlot(@Param('id') id: string) {
    return this.bannerSlots.duplicateSlot(id);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Post('admin/banner-slots/:id/items')
  createBannerItem(@Param('id') id: string, @Body() body: unknown) {
    return this.bannerSlots.createItem(id, body);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Patch('admin/banner-slots/:slotId/items/:itemId')
  updateBannerItem(
    @Param('slotId') slotId: string,
    @Param('itemId') itemId: string,
    @Body() body: unknown,
  ) {
    return this.bannerSlots.updateItem(slotId, itemId, body);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Delete('admin/banner-slots/:slotId/items/:itemId')
  deleteBannerItem(@Param('slotId') slotId: string, @Param('itemId') itemId: string) {
    return this.bannerSlots.deleteItem(slotId, itemId);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Post('admin/banner-slots/:id/reorder-items')
  reorderBannerItems(@Param('id') id: string, @Body() body: unknown) {
    return this.bannerSlots.reorderItems(id, body);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read') @Get('admin/blogs') adminBlogs(@Query('q') q?: string) {
    return this.cms.listAllBlogs(q);
  }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write') @Post('admin/blogs') createBlog(@Body() body: Record<string, unknown>) { return this.cms.createBlog(body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write') @Patch('admin/blogs/:id') updateBlog(@Param('id') id: string, @Body() body: Record<string, unknown>) { return this.cms.updateBlog(id, body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write') @Delete('admin/blogs/:id') deleteBlog(@Param('id') id: string) { return this.cms.deleteBlog(id); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Post('admin/blogs/:id/publish')
  @ApiOperation({ summary: 'Publish a blog post — idempotent, preserves original publishedAt' })
  publishBlog(@Param('id') id: string) { return this.cms.publishBlog(id); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Post('admin/blogs/:id/unpublish')
  @ApiOperation({ summary: 'Unpublish a blog post — idempotent, clears publishedAt' })
  unpublishBlog(@Param('id') id: string) { return this.cms.unpublishBlog(id); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read') @Get('admin/contacts') contacts() { return this.cms.listContacts(); }

  // ─── Admin Experience Platform ─────────────────────────────────────────────

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read')
  @Get('admin/cms/overview')
  cmsOverview() { return this.cms.getCmsOverview(); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read')
  @Get('admin/cms/pages')
  listPages(
    @Query('q') q?: string,
    @Query('type') pageType?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.cms.listCmsPages({
      q, pageType, status,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 50,
    });
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read')
  @Get('admin/cms/pages/:id')
  getPage(@Param('id') id: string) { return this.cms.getCmsPage(id); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Post('admin/cms/pages')
  createPage(@Body() body: Record<string, unknown>, @CurrentUser() admin: JwtPayload) {
    return this.cms.createCmsPage(body, admin.sub);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Patch('admin/cms/pages/:id')
  updatePage(@Param('id') id: string, @Body() body: Record<string, unknown>, @CurrentUser() admin: JwtPayload) {
    return this.cms.updateCmsPage(id, body, admin.sub);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Delete('admin/cms/pages/:id')
  deletePage(@Param('id') id: string, @CurrentUser() admin: JwtPayload) {
    return this.cms.deleteCmsPage(id, admin.sub);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Post('admin/cms/pages/:id/publish')
  publishPage(@Param('id') id: string, @CurrentUser() admin: JwtPayload) {
    return this.cms.publishCmsPage(id, admin.sub);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Post('admin/cms/pages/:id/unpublish')
  unpublishPage(@Param('id') id: string, @CurrentUser() admin: JwtPayload) {
    return this.cms.unpublishCmsPage(id, admin.sub);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Post('admin/cms/pages/:id/submit-review')
  submitReview(@Param('id') id: string, @CurrentUser() admin: JwtPayload) {
    return this.cms.submitCmsPageReview(id, admin.sub);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read')
  @Get('admin/cms/pages/:id/versions')
  pageVersions(@Param('id') id: string) { return this.cms.listCmsPageVersions(id); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Post('admin/cms/pages/:id/versions/:version/restore')
  restoreVersion(
    @Param('id') id: string,
    @Param('version') version: string,
    @CurrentUser() admin: JwtPayload,
  ) {
    return this.cms.restoreCmsPageVersion(id, Number(version), admin.sub);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read')
  @Get('admin/cms/components')
  adminComponents() { return this.cms.listComponents(); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read')
  @Get('admin/cms/templates')
  templates(@Query('type') type?: string) { return this.cms.listTemplates(type); }

  // Preview + blocks (14.2)
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read')
  @Get('admin/cms/pages/:id/preview')
  previewPage(@Param('id') id: string) { return this.cms.previewPage(id); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Put('admin/cms/pages/:id/blocks')
  saveBlocks(@Param('id') id: string, @Body() body: { blocks: unknown[] }, @CurrentUser() admin: JwtPayload) {
    return this.cms.saveBlocks(id, body.blocks ?? [], admin.sub);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Post('admin/cms/pages/:id/blocks')
  addBlock(@Param('id') id: string, @Body() body: Record<string, unknown>, @CurrentUser() admin: JwtPayload) {
    return this.cms.addBlock(id, body, admin.sub);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Delete('admin/cms/pages/:id/blocks/:blockId')
  removeBlock(@Param('id') id: string, @Param('blockId') blockId: string, @CurrentUser() admin: JwtPayload) {
    return this.cms.removeBlock(id, blockId, admin.sub);
  }

  // Menus (14.3)
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read')
  @Get('admin/cms/menus')
  menus() { return this.cms.listMenus(); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read')
  @Get('admin/cms/menus/:id')
  getMenu(@Param('id') id: string) { return this.cms.getMenu(id); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Post('admin/cms/menus')
  createMenu(@Body() body: Record<string, unknown>) { return this.cms.createMenu(body); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Patch('admin/cms/menus/:id')
  updateMenu(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    return this.cms.updateMenu(id, body);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Delete('admin/cms/menus/:id')
  deleteMenu(@Param('id') id: string) { return this.cms.deleteMenu(id); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Put('admin/cms/menus/:id/items')
  replaceMenuItems(@Param('id') id: string, @Body() body: { items: Array<Record<string, unknown>> }) {
    return this.cms.replaceMenuItems(id, body.items ?? []);
  }

  // Widgets
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read')
  @Get('admin/cms/widgets')
  widgets() { return this.cms.listWidgets(); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Post('admin/cms/widgets')
  createWidget(@Body() body: Record<string, unknown>) { return this.cms.createWidget(body); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Patch('admin/cms/widgets/:id')
  updateWidget(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    return this.cms.updateWidget(id, body);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Delete('admin/cms/widgets/:id')
  deleteWidget(@Param('id') id: string) { return this.cms.deleteWidget(id); }

  // FAQs (14.3)
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read')
  @Get('admin/cms/faqs')
  adminFaqs(@Query('q') q?: string) { return this.cms.listAllFaqs(q); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Post('admin/cms/faqs')
  createFaq(@Body() body: Record<string, unknown>) { return this.cms.createFaqAdmin(body); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Patch('admin/cms/faqs/:id')
  updateFaq(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    return this.cms.updateFaqAdmin(id, body);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Delete('admin/cms/faqs/:id')
  deleteFaq(@Param('id') id: string) { return this.cms.deleteFaqAdmin(id); }

  // Policies (14.3)
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read')
  @Get('admin/cms/policies')
  adminPolicies(@Query('q') q?: string, @Query('type') type?: string) {
    return this.cms.listPolicies({ q, type });
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read')
  @Get('admin/cms/policies/:id')
  getPolicy(@Param('id') id: string) { return this.cms.getPolicy(id); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Post('admin/cms/policies')
  createPolicy(@Body() body: Record<string, unknown>) { return this.cms.createPolicy(body); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Patch('admin/cms/policies/:id')
  updatePolicy(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    return this.cms.updatePolicy(id, body);
  }

  // Policies previously had no publish route at all, so the admin's Publish
  // button could only toggle a local flag. Both calls are idempotent and write
  // their audit event in the same transaction as the flag.
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Post('admin/cms/policies/:id/publish')
  @ApiOperation({ summary: 'Publish a policy (idempotent)' })
  publishPolicy(@Param('id') id: string, @CurrentUser() admin: JwtPayload) {
    return this.cms.setPolicyPublished(id, true, admin.sub);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Post('admin/cms/policies/:id/unpublish')
  @ApiOperation({ summary: 'Unpublish a policy (idempotent)' })
  unpublishPolicy(@Param('id') id: string, @CurrentUser() admin: JwtPayload) {
    return this.cms.setPolicyPublished(id, false, admin.sub);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Delete('admin/cms/policies/:id')
  deletePolicy(@Param('id') id: string) { return this.cms.deletePolicy(id); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read')
  @Get('admin/cms/site-chrome')
  @ApiOperation({ summary: 'Admin: get footer & site chrome' })
  adminGetSiteChrome() {
    return this.cms.getSiteChrome();
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Put('admin/cms/site-chrome')
  @ApiOperation({ summary: 'Admin: update footer & site chrome' })
  adminUpsertSiteChrome(@Body() body: unknown) {
    return this.cms.upsertSiteChrome(body);
  }

  // Blog detail for editor
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read')
  @Get('admin/blogs/:id')
  getBlogAdmin(@Param('id') id: string) { return this.cms.getBlogById(id); }

  // ─── 14.4 Templates & personalization ──────────────────────────────────────

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Post('admin/cms/templates')
  createTemplate(@Body() body: Record<string, unknown>) {
    return this.cms.createTemplate(body);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Post('admin/cms/templates/:id/create-page')
  createFromTemplate(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
    @CurrentUser() admin: JwtPayload,
  ) {
    return this.cms.createPageFromTemplate(id, body, admin.sub);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read')
  @Get('admin/cms/segments')
  segmentOptions() { return this.cms.listSegmentOptions(); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Post('admin/cms/pages/:id/schedule')
  schedulePage(
    @Param('id') id: string,
    @Body() body: { scheduledAt: string },
    @CurrentUser() admin: JwtPayload,
  ) {
    return this.cms.scheduleCmsPage(id, body.scheduledAt, admin.sub);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Post('admin/cms/pages/process-scheduled')
  processScheduled(@CurrentUser() admin: JwtPayload) {
    return this.cms.processScheduledPublishes(admin.sub);
  }

  // ─── 14.5 AI & localization ────────────────────────────────────────────────

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Post('admin/cms/ai/landing')
  aiLanding(@Body() body: Record<string, unknown>, @CurrentUser() admin: JwtPayload) {
    return this.cms.generateLandingAi(body, admin.sub);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Post('admin/cms/ai/blog')
  aiBlog(@Body() body: Record<string, unknown>, @CurrentUser() admin: JwtPayload) {
    return this.cms.generateBlogAi(body, admin.sub);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Post('admin/cms/ai/faqs')
  aiFaqs(@Body() body: Record<string, unknown>, @CurrentUser() admin: JwtPayload) {
    return this.cms.generateFaqsAi(body, admin.sub);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read')
  @Get('admin/cms/locales')
  locales() { return this.cms.listLocales(); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read')
  @Get('admin/cms/pages/:id/translations')
  translations(@Param('id') id: string) { return this.cms.listTranslations(id); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Put('admin/cms/pages/:id/translations/:locale')
  upsertTranslation(
    @Param('id') id: string,
    @Param('locale') locale: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.cms.upsertTranslation(id, locale, body);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Post('admin/cms/pages/:id/translations/:locale/publish')
  publishTranslation(@Param('id') id: string, @Param('locale') locale: string) {
    return this.cms.publishTranslation(id, locale);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Post('admin/cms/pages/:id/translations/:locale/ai')
  aiTranslate(
    @Param('id') id: string,
    @Param('locale') locale: string,
    @CurrentUser() admin: JwtPayload,
  ) {
    return this.cms.aiTranslatePage(id, locale, admin.sub);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read')
  @Get('admin/cms/pages/:id/hreflang')
  hreflang(@Param('id') id: string) { return this.cms.buildHreflang(id); }

  // ─── 14.6 Preview, analytics, audit ────────────────────────────────────────

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Post('admin/cms/pages/:id/preview-token')
  createPreviewToken(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
    @CurrentUser() admin: JwtPayload,
  ) {
    return this.cms.createPreviewToken(id, body, admin.sub);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read')
  @Get('admin/cms/pages/:id/preview-tokens')
  listPreviewTokens(@Param('id') id: string) { return this.cms.listPreviewTokens(id); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read')
  @Get('admin/cms/analytics')
  analytics(@Query('days') days?: string) {
    return this.cms.contentAnalytics(days ? Number(days) : 30);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read')
  @Get('admin/cms/audit')
  audit(
    @Query('entityType') entityType?: string,
    @Query('entityId') entityId?: string,
    @Query('limit') limit?: string,
  ) {
    return this.cms.auditLog({
      entityType,
      entityId,
      limit: limit ? Number(limit) : 50,
    });
  }

  // ─── Public: Content Sections ──────────────────────────────────────────────

  @Public()
  @Get('content/sections')
  @ApiOperation({ summary: 'Active merchandising sections for a page placement' })
  publicSections(@Query('placement') placement?: string) {
    return this.contentSections.getPublicSections(placement ?? 'homepage');
  }

  @Public()
  @Get('content/age-groups')
  @ApiOperation({ summary: 'Active age groups for Shop by Age' })
  async publicAgeGroups() {
    return this.mediaVariants.withVariants(await this.contentSections.getPublicAgeGroups());
  }

  @Public()
  @Get('content/age-groups/:slug')
  @ApiOperation({ summary: 'Age group by slug — used by storefront age page' })
  publicAgeGroup(@Param('slug') slug: string) {
    return this.contentSections.getAgeGroupBySlug(slug);
  }

  // ─── Admin: Content Sections ───────────────────────────────────────────────

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read')
  @Get('admin/content/sections')
  @ApiOperation({ summary: 'List all merchandising sections' })
  listSections(
    @Query('placement') placement?: string,
    @Query('status') status?: string,
    @Query('q') q?: string,
  ) {
    return this.contentSections.listSections({ placement, status, q });
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read')
  @Get('admin/content/sections/:id')
  getSection(@Param('id') id: string) {
    return this.contentSections.getSection(id);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Post('admin/content/sections')
  createSection(@Body() body: unknown) {
    return this.contentSections.createSection(body);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Patch('admin/content/sections/:id')
  updateSection(@Param('id') id: string, @Body() body: unknown) {
    return this.contentSections.updateSection(id, body);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Delete('admin/content/sections/:id')
  deleteSection(@Param('id') id: string) {
    return this.contentSections.deleteSection(id);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Post('admin/content/sections/:id/publish')
  publishSection(@Param('id') id: string) {
    return this.contentSections.publishSection(id);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Post('admin/content/sections/:id/unpublish')
  unpublishSection(@Param('id') id: string) {
    return this.contentSections.unpublishSection(id);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Post('admin/content/sections/:id/duplicate')
  duplicateSection(@Param('id') id: string) {
    return this.contentSections.duplicateSection(id);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Patch('admin/content/sections/reorder')
  reorderSections(@Body() body: { ids: string[] }) {
    return this.contentSections.reorderSections(body.ids ?? []);
  }

  // Section items

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read')
  @Get('admin/content/sections/:id/items')
  listSectionItems(@Param('id') id: string) {
    return this.contentSections.listItems(id);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Post('admin/content/sections/:id/items')
  addSectionItem(@Param('id') id: string, @Body() body: unknown) {
    return this.contentSections.addItem(id, body);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Patch('admin/content/sections/:id/items/:itemId')
  updateSectionItem(
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() body: unknown,
  ) {
    return this.contentSections.updateItem(id, itemId, body);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Delete('admin/content/sections/:id/items/:itemId')
  deleteSectionItem(@Param('id') id: string, @Param('itemId') itemId: string) {
    return this.contentSections.deleteItem(id, itemId);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Patch('admin/content/sections/:id/items/reorder')
  reorderSectionItems(@Param('id') id: string, @Body() body: { ids: string[] }) {
    return this.contentSections.reorderItems(id, body.ids ?? []);
  }

  // ─── Admin: Age Groups ─────────────────────────────────────────────────────

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read')
  @Get('admin/content/age-groups')
  listAgeGroups() {
    return this.contentSections.listAgeGroupsAdmin();
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Post('admin/content/age-groups')
  createAgeGroup(@Body() body: unknown) {
    return this.contentSections.createAgeGroup(body);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Patch('admin/content/age-groups/:id')
  updateAgeGroup(@Param('id') id: string, @Body() body: unknown) {
    return this.contentSections.updateAgeGroup(id, body);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Delete('admin/content/age-groups/:id')
  deleteAgeGroup(@Param('id') id: string) {
    return this.contentSections.deleteAgeGroup(id);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write')
  @Patch('admin/content/age-groups/reorder')
  reorderAgeGroups(@Body() body: { ids: string[] }) {
    return this.contentSections.reorderAgeGroups(body.ids ?? []);
  }
}
