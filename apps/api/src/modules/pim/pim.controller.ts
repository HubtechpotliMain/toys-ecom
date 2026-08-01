import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, RequirePermissions } from '../../common/decorators';
import { PimService } from './pim.service';
import {
  AddSetAttributeDto,
  CreateAttributeDto,
  CreateAttributeGroupDto,
  CreateAttributeSetDto,
  CreateCatalogRuleDto,
  CreateProductTypeDto,
  CreateTemplateDto,
  SaveAttributeValueDto,
  SetBrandScopesDto,
  SetCategoryProductTypeDto,
  UpdateAttributeDto,
  UpdateAttributeGroupDto,
  UpdateAttributeSetDto,
  UpdateCatalogRuleDto,
  UpdateProductTypeDto,
  UpdateTemplateDto,
  UpsertBrandDefaultsDto,
  UpsertComplianceDto,
  UpsertContentDto,
  UpsertExtensionDto,
  UpsertGiftingDto,
  UpsertSearchMetaDto,
  UpsertSeoDto,
  ReplaceSpecificationsDto,
  ReplaceMediaDto,
  MediaItemDto,
} from './dto/pim-write.dto';

/**
 * Admin PIM — under global prefix `/v1` (ProductView contract v1).
 * Routes: `/v1/admin/pim/...`
 */
@ApiTags('pim')
@ApiBearerAuth()
@AdminOnly()
@Controller('admin/pim')
export class PimController {
  constructor(private readonly pim: PimService) {}

  @RequirePermissions('plm:read')
  @Get('product-types')
  productTypes() {
    return this.pim.productTypes();
  }

  @RequirePermissions('plm:write')
  @Post('product-types')
  createProductType(@Body() body: CreateProductTypeDto) {
    return this.pim.createProductType(body);
  }

  @RequirePermissions('plm:write')
  @Patch('product-types/:id')
  updateProductType(@Param('id') id: string, @Body() body: UpdateProductTypeDto) {
    return this.pim.updateProductType(id, body);
  }

  @RequirePermissions('plm:read')
  @Get('attribute-groups')
  attributeGroups() {
    return this.pim.attributeGroups();
  }

  @RequirePermissions('plm:write')
  @Post('attribute-groups')
  createAttributeGroup(@Body() body: CreateAttributeGroupDto) {
    return this.pim.createAttributeGroup(body);
  }

  @RequirePermissions('plm:write')
  @Patch('attribute-groups/:id')
  updateAttributeGroup(@Param('id') id: string, @Body() body: UpdateAttributeGroupDto) {
    return this.pim.updateAttributeGroup(id, body);
  }

  @RequirePermissions('plm:read', 'attributes:read')
  @Get('attributes')
  attributes() {
    return this.pim.attributes();
  }

  @RequirePermissions('plm:write', 'attributes:write')
  @Post('attributes')
  createAttribute(@Body() body: CreateAttributeDto) {
    return this.pim.createAttribute(body);
  }

  @RequirePermissions('plm:write', 'attributes:write')
  @Patch('attributes/:id')
  updateAttribute(@Param('id') id: string, @Body() body: UpdateAttributeDto) {
    return this.pim.updateAttribute(id, body);
  }

  @RequirePermissions('plm:read')
  @Get('attribute-sets')
  attributeSets() {
    return this.pim.attributeSets();
  }

  @RequirePermissions('plm:read')
  @Get('attribute-sets/:id')
  getSetDetail(@Param('id') id: string) {
    return this.pim.getSetDetail(id);
  }

  @RequirePermissions('plm:write')
  @Post('attribute-sets')
  createAttributeSet(@Body() body: CreateAttributeSetDto) {
    return this.pim.createAttributeSet(body);
  }

  @RequirePermissions('plm:write')
  @Patch('attribute-sets/:id')
  updateAttributeSet(@Param('id') id: string, @Body() body: UpdateAttributeSetDto) {
    return this.pim.updateAttributeSet(id, body);
  }

  @RequirePermissions('plm:write')
  @Post('attribute-sets/:id/attributes')
  addSetAttribute(@Param('id') id: string, @Body() body: AddSetAttributeDto) {
    return this.pim.addSetAttribute(id, body);
  }

  @RequirePermissions('plm:write')
  @Delete('attribute-sets/:id/attributes/:attributeId')
  removeSetAttribute(@Param('id') id: string, @Param('attributeId') attributeId: string) {
    return this.pim.removeSetAttribute(id, attributeId);
  }

  @RequirePermissions('plm:write')
  @Put('attribute-sets/:id/brands')
  setBrandScopes(@Param('id') id: string, @Body() body: SetBrandScopesDto) {
    return this.pim.setBrandScopes(id, body.brandIds ?? []);
  }

  @RequirePermissions('plm:read')
  @Get('templates')
  templates() {
    return this.pim.templates();
  }

  @RequirePermissions('plm:read')
  @Get('templates/:id')
  template(@Param('id') id: string) {
    return this.pim.template(id);
  }

  @RequirePermissions('plm:write')
  @Post('templates')
  createTemplate(@Body() body: CreateTemplateDto) {
    return this.pim.createTemplate(body);
  }

  @RequirePermissions('plm:write')
  @Patch('templates/:id')
  updateTemplate(@Param('id') id: string, @Body() body: UpdateTemplateDto) {
    return this.pim.updateTemplate(id, body);
  }

  @RequirePermissions('plm:read')
  @Get('families')
  families() {
    return this.pim.families();
  }

  @RequirePermissions('plm:write')
  @Put('categories/:categoryId/product-type')
  setCategoryProductType(@Param('categoryId') categoryId: string, @Body() body: SetCategoryProductTypeDto) {
    return this.pim.setCategoryProductType(categoryId, body.productTypeId);
  }

  @RequirePermissions('plm:read')
  @Get('rules')
  listRules() {
    return this.pim.listRules();
  }

  @RequirePermissions('plm:read')
  @Get('rules/resolve')
  resolveRules(
    @Query('categoryId') categoryId?: string,
    @Query('productTypeId') productTypeId?: string,
    @Query('brandId') brandId?: string,
  ) {
    return this.pim.resolveRules({ categoryId, productTypeId, brandId });
  }

  @RequirePermissions('plm:read')
  @Get('rules/:id')
  getRule(@Param('id') id: string) {
    return this.pim.getRule(id);
  }

  @RequirePermissions('plm:write')
  @Post('rules')
  createRule(@Body() body: CreateCatalogRuleDto) {
    return this.pim.createRule(body);
  }

  @RequirePermissions('plm:write')
  @Patch('rules/:id')
  updateRule(@Param('id') id: string, @Body() body: UpdateCatalogRuleDto) {
    return this.pim.updateRule(id, body);
  }

  @RequirePermissions('plm:write')
  @Delete('rules/:id')
  deleteRule(@Param('id') id: string) {
    return this.pim.deleteRule(id);
  }

  @RequirePermissions('plm:read')
  @Get('brands/:brandId/defaults')
  brandDefaults(@Param('brandId') brandId: string) {
    return this.pim.brandDefaults(brandId);
  }

  @RequirePermissions('plm:write')
  @Put('brands/:brandId/defaults')
  upsertBrandDefaults(@Param('brandId') brandId: string, @Body() body: UpsertBrandDefaultsDto) {
    return this.pim.upsertBrandDefaults(brandId, body);
  }

  @RequirePermissions('plm:read')
  @Get('form')
  form(
    @Query('categoryId') categoryId?: string,
    @Query('productTypeId') productTypeId?: string,
    @Query('brandId') brandId?: string,
    @Query('productId') productId?: string,
  ) {
    return this.pim.formFor({ categoryId, productTypeId, brandId, productId });
  }

  @RequirePermissions('plm:read')
  @Get('products/:id/extension')
  extension(@Param('id') id: string) {
    return this.pim.extension(id);
  }

  @RequirePermissions('plm:write')
  @Put('products/:id/extension')
  upsertExtension(@Param('id') id: string, @Body() body: UpsertExtensionDto) {
    return this.pim.upsertExtension(id, body);
  }

  @RequirePermissions('plm:read')
  @Get('products/:id/attributes')
  attributeValues(@Param('id') id: string) {
    return this.pim.attributeValues(id);
  }

  @RequirePermissions('plm:write')
  @Put('products/:id/attributes/:attributeId')
  saveAttributeValue(
    @Param('id') id: string,
    @Param('attributeId') attributeId: string,
    @Body() body: Omit<SaveAttributeValueDto, 'attributeId'>,
  ) {
    return this.pim.saveAttributeValue(id, { ...body, attributeId });
  }

  @RequirePermissions('plm:read')
  @Get('products/:id/content')
  content(@Param('id') id: string) {
    return this.pim.content(id);
  }

  @RequirePermissions('plm:write')
  @Put('products/:id/content/:section')
  upsertContent(
    @Param('id') id: string,
    @Param('section') section: string,
    @Body() body: Omit<UpsertContentDto, 'section'>,
  ) {
    return this.pim.upsertContent(id, { section, items: body.items, generatedByAi: body.generatedByAi, locale: body.locale });
  }

  @RequirePermissions('plm:read')
  @Get('products/:id/compliance')
  compliance(@Param('id') id: string) {
    return this.pim.compliance(id);
  }

  @RequirePermissions('plm:write')
  @Put('products/:id/compliance')
  upsertCompliance(@Param('id') id: string, @Body() body: UpsertComplianceDto) {
    return this.pim.upsertCompliance(id, body);
  }

  @RequirePermissions('plm:read')
  @Get('products/:id/seo')
  seo(@Param('id') id: string) {
    return this.pim.seo(id);
  }

  @RequirePermissions('plm:write')
  @Put('products/:id/seo')
  upsertSeo(@Param('id') id: string, @Body() body: UpsertSeoDto) {
    return this.pim.upsertSeo(id, body);
  }

  @RequirePermissions('plm:read')
  @Get('products/:id/gifting')
  gifting(@Param('id') id: string) {
    return this.pim.gifting(id);
  }

  @RequirePermissions('plm:write')
  @Put('products/:id/gifting')
  upsertGifting(@Param('id') id: string, @Body() body: UpsertGiftingDto) {
    return this.pim.upsertGifting(id, body);
  }

  @RequirePermissions('plm:read')
  @Get('products/:id/specifications')
  specifications(@Param('id') id: string) {
    return this.pim.specifications(id);
  }

  @RequirePermissions('plm:write')
  @Put('products/:id/specifications')
  replaceSpecifications(@Param('id') id: string, @Body() body: ReplaceSpecificationsDto) {
    return this.pim.replaceSpecifications(id, body);
  }

  @RequirePermissions('plm:write')
  @Put('products/:id/collections')
  setCollections(@Param('id') id: string, @Body() body: { collectionIds: string[] }) {
    return this.pim.setProductCollections(id, body.collectionIds ?? []);
  }

  @RequirePermissions('plm:read')
  @Get('products/:id/media')
  listMedia(@Param('id') id: string) {
    return this.pim.media(id);
  }

  @RequirePermissions('plm:write')
  @Put('products/:id/media')
  replaceMedia(@Param('id') id: string, @Body() body: ReplaceMediaDto) {
    return this.pim.replaceMedia(id, body);
  }

  @RequirePermissions('plm:write')
  @Post('products/:id/media')
  addMedia(@Param('id') id: string, @Body() body: MediaItemDto) {
    return this.pim.addMediaItem(id, body);
  }

  @RequirePermissions('plm:write')
  @Delete('products/:id/media/:mediaId')
  removeMedia(@Param('id') id: string, @Param('mediaId') mediaId: string) {
    return this.pim.removeMediaItem(mediaId, id);
  }

  @RequirePermissions('plm:read')
  @Get('products/:id/search-meta')
  searchMeta(@Param('id') id: string) {
    return this.pim.searchMeta(id);
  }

  @RequirePermissions('plm:write')
  @Put('products/:id/search-meta')
  upsertSearchMeta(@Param('id') id: string, @Body() body: UpsertSearchMetaDto) {
    return this.pim.upsertSearchMeta(id, body);
  }

  @RequirePermissions('plm:read')
  @Get('products/:id/intelligence')
  intelligenceFor(@Param('id') id: string) {
    return this.pim.intelligenceFor(id);
  }

  @RequirePermissions('plm:write')
  @Post('products/:id/intelligence/compute')
  computeIntelligence(@Param('id') id: string) {
    return this.pim.computeIntelligence(id);
  }

  @RequirePermissions('plm:read')
  @Get('products/:id/activity')
  activity(@Param('id') id: string) {
    return this.pim.activity(id);
  }

  /** Live customer preview — desktop or mobile viewport (PDPView v1) */
  @RequirePermissions('plm:read')
  @Get('products/:id/preview')
  preview(@Param('id') id: string, @Query('viewport') viewport?: string) {
    const vp = viewport === 'mobile' ? 'mobile' : 'desktop';
    return this.pim.preview(id, vp);
  }

  /** Frozen ProductView v1 — public projection (no costPrice) */
  @RequirePermissions('plm:read')
  @Get('products/:id/view')
  assembleView(@Param('id') id: string) {
    return this.pim.assembleView(id);
  }
}
