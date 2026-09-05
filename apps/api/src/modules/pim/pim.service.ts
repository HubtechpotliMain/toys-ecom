import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PimRepository } from './pim.repository';
import { DynamicFormService } from './dynamic-form.service';
import { ProductIntelligenceService } from './product-intelligence.service';
import { CatalogRulesService } from './catalog-rules.service';
import { ProductViewAssembler } from './product-view.assembler';
import { PimDualWriteService } from './pim-dual-write.service';
import { ProductLifecycleEvents } from './product-lifecycle.events';
import {
  normalizeKeywordList,
  pickDefined,
  type AddSetAttributeDto,
  type CreateAttributeDto,
  type CreateAttributeGroupDto,
  type CreateAttributeSetDto,
  type CreateCatalogRuleDto,
  type CreateProductTypeDto,
  type CreateTemplateDto,
  type SaveAttributeValueDto,
  type UpdateAttributeDto,
  type UpdateAttributeGroupDto,
  type UpdateAttributeSetDto,
  type UpdateCatalogRuleDto,
  type UpdateProductTypeDto,
  type UpdateTemplateDto,
  type UpsertBrandDefaultsDto,
  type UpsertComplianceDto,
  type UpsertContentDto,
  type UpsertExtensionDto,
  type UpsertGiftingDto,
  type UpsertSearchMetaDto,
  type UpsertSeoDto,
  type ReplaceSpecificationsDto,
  type ReplaceMediaDto,
} from './dto/pim-write.dto';

@Injectable()
export class PimService {
  constructor(
    private readonly repo: PimRepository,
    private readonly form: DynamicFormService,
    private readonly intelligence: ProductIntelligenceService,
    private readonly rules: CatalogRulesService,
    private readonly assembler: ProductViewAssembler,
    private readonly dualWrite: PimDualWriteService,
    private readonly lifecycle: ProductLifecycleEvents,
  ) {}

  // ── Catalog structure (read) ───────────────────────────────────────────────
  productTypes() {
    return this.repo.listProductTypes();
  }
  attributeSets() {
    return this.repo.listAttributeSets();
  }
  attributeGroups() {
    return this.repo.listGroups();
  }
  attributes() {
    return this.repo.listAttributes();
  }
  templates() {
    return this.repo.listTemplates();
  }
  async template(id: string) {
    const t = await this.repo.getTemplate(id);
    if (!t) throw new NotFoundException('Template not found');
    return t;
  }
  families() {
    return this.repo.listFamilies();
  }

  // ── Catalog structure (write) ──────────────────────────────────────────────
  createProductType(data: CreateProductTypeDto) {
    return this.repo.createProductType(pickDefined(data) as never);
  }
  updateProductType(id: string, data: UpdateProductTypeDto) {
    return this.repo.updateProductType(id, pickDefined(data) as never);
  }
  createAttributeGroup(data: CreateAttributeGroupDto) {
    return this.repo.createAttributeGroup(pickDefined(data) as never);
  }
  updateAttributeGroup(id: string, data: UpdateAttributeGroupDto) {
    return this.repo.updateAttributeGroup(id, pickDefined(data) as never);
  }
  createAttribute(data: CreateAttributeDto) {
    return this.repo.createAttribute({
      code: data.code,
      name: data.name,
      type: data.type,
      options: data.options,
    });
  }
  updateAttribute(id: string, data: UpdateAttributeDto) {
    return this.repo.updateAttribute(id, pickDefined(data) as never);
  }
  createAttributeSet(data: CreateAttributeSetDto) {
    return this.repo.createAttributeSet(pickDefined(data) as never);
  }
  updateAttributeSet(id: string, data: UpdateAttributeSetDto) {
    return this.repo.updateAttributeSet(id, pickDefined(data) as never);
  }
  async getSetDetail(id: string) {
    const members = await this.repo.getSetAttributes(id);
    const brandLinks = await this.repo.getSetBrandIds([id]);
    return { members, brandIds: brandLinks.map((b) => b.brandId) };
  }
  addSetAttribute(setId: string, data: AddSetAttributeDto) {
    return this.repo.addSetAttribute({
      attributeSetId: setId,
      attributeId: data.attributeId,
      groupId: data.groupId,
      required: data.required ?? false,
      dataType: data.dataType ?? 'text',
      variantAxis: data.variantAxis ?? false,
      sortOrder: data.sortOrder ?? 0,
    });
  }
  removeSetAttribute(setId: string, attributeId: string) {
    return this.repo.removeSetAttribute(setId, attributeId);
  }
  setBrandScopes(setId: string, brandIds: string[]) {
    return this.repo.setBrandScopes(setId, brandIds);
  }
  createTemplate(data: CreateTemplateDto) {
    return this.repo.createTemplate(pickDefined(data) as never);
  }
  updateTemplate(id: string, data: UpdateTemplateDto) {
    return this.repo.updateTemplate(id, pickDefined(data) as never);
  }
  setCategoryProductType(categoryId: string, productTypeId: string) {
    return this.repo.setCategoryProductType(categoryId, productTypeId);
  }

  // ── Rules ──────────────────────────────────────────────────────────────────
  listRules() {
    return this.repo.listRules();
  }
  async getRule(id: string) {
    const r = await this.repo.getRule(id);
    if (!r) throw new NotFoundException('Rule not found');
    return r;
  }
  createRule(data: CreateCatalogRuleDto) {
    return this.repo.createRule(pickDefined(data) as never);
  }
  updateRule(id: string, data: UpdateCatalogRuleDto) {
    return this.repo.updateRule(id, pickDefined(data) as never);
  }
  deleteRule(id: string) {
    return this.repo.softDeleteRule(id);
  }
  resolveRules(input: { categoryId?: string; productTypeId?: string; brandId?: string }) {
    return this.rules.resolve(input);
  }

  // ── Brand defaults ─────────────────────────────────────────────────────────
  brandDefaults(brandId: string) {
    return this.repo.getBrandDefaults(brandId);
  }
  upsertBrandDefaults(brandId: string, data: UpsertBrandDefaultsDto) {
    return this.repo.upsertBrandDefaults(brandId, pickDefined(data) as never);
  }

  // ── Dynamic form — attribute.code is the only rule match key ───────────────
  async formFor(input: { categoryId?: string; productTypeId?: string; brandId?: string; productId?: string }) {
    const [schema, resolved] = await Promise.all([this.form.resolveForm(input), this.rules.resolve(input)]);
    const required = new Set(resolved.requiredAttributes.map((c) => c.toLowerCase()));
    for (const g of schema.groups) {
      for (const f of g.fields) {
        if (required.has(f.code.toLowerCase())) f.required = true;
      }
    }
    return { ...schema, rules: resolved };
  }

  // ── Product-scoped data ────────────────────────────────────────────────────
  extension(productId: string) {
    return this.repo.getExtension(productId);
  }
  async upsertExtension(productId: string, data: UpsertExtensionDto) {
    const patch = pickDefined(data) as Record<string, unknown>;
    if (patch.launchAt && typeof patch.launchAt === 'string') patch.launchAt = new Date(patch.launchAt);
    if (patch.discontinueAt && typeof patch.discontinueAt === 'string') {
      patch.discontinueAt = new Date(patch.discontinueAt);
    }
    const row = await this.repo.upsertExtension(productId, patch as never);
    this.lifecycle.emit('product.updated', productId);
    return row;
  }
  content(productId: string) {
    return this.repo.getContent(productId);
  }
  async upsertContent(productId: string, body: UpsertContentDto) {
    const row = await this.repo.upsertContent(productId, body.section, body.items ?? [], {
      generatedByAi: body.generatedByAi ?? false,
      locale: body.locale,
    });
    await this.dualWrite.syncContentToProduct(productId);
    this.lifecycle.emit('content.updated', productId);
    void this.intelligence.compute(productId);
    return row;
  }
  compliance(productId: string) {
    return this.repo.getCompliance(productId);
  }
  async upsertCompliance(productId: string, data: UpsertComplianceDto) {
    const row = await this.repo.upsertCompliance(productId, pickDefined(data) as never);
    this.lifecycle.emit('compliance.updated', productId);
    void this.intelligence.compute(productId);
    return row;
  }
  media(productId: string) {
    return this.repo.getMedia(productId);
  }
  /**
   * Reject media rows that reference a variant of a different product or an
   * asset that does not exist. Client-supplied variant↔media relationships are
   * never trusted: a bad mapping is unreachable in the storefront and leaves
   * an orphan row behind, so it is refused rather than written and ignored.
   */
  private async assertMediaRefsValid(
    productId: string,
    items: Array<{ assetId: string; variantId?: string | null }>,
  ) {
    if (!items.length) return;

    const assetIds = [...new Set(items.map((i) => i.assetId))];
    const knownAssets = new Set(await this.repo.existingAssetIds(assetIds));
    const missingAsset = assetIds.find((id) => !knownAssets.has(id));
    if (missingAsset) {
      throw new BadRequestException(`Unknown media asset: ${missingAsset}`);
    }

    const variantIds = [...new Set(items.map((i) => i.variantId).filter((v): v is string => !!v))];
    if (!variantIds.length) return;
    const owned = new Set(await this.repo.variantIdsForProduct(productId));
    const foreign = variantIds.find((id) => !owned.has(id));
    if (foreign) {
      throw new BadRequestException(`Variant ${foreign} does not belong to this product`);
    }
  }

  async replaceMedia(productId: string, data: ReplaceMediaDto) {
    const items = data.items ?? [];
    await this.assertMediaRefsValid(productId, items);
    const rows = await this.repo.replaceMedia(productId, items);
    this.lifecycle.emit('media.updated', productId);
    return rows;
  }
  async addMediaItem(
    productId: string,
    body: { assetId: string; role: string; variantId?: string | null; sortOrder?: number },
  ) {
    await this.assertMediaRefsValid(productId, [body]);
    const row = await this.repo.addMedia(productId, body.assetId, body.role, body.variantId, body.sortOrder ?? 0);
    this.lifecycle.emit('media.updated', productId);
    return row;
  }
  async removeMediaItem(mediaId: string, productId: string) {
    await this.repo.removeMedia(mediaId);
    this.lifecycle.emit('media.updated', productId);
    return { ok: true };
  }
  async specifications(productId: string) {
    const rows = await this.repo.getSpecifications(productId);
    return rows.map((r) => ({
      id: r.id,
      productId: r.productId,
      key: r.specKey,
      value: r.specValue,
      group: r.specGroup,
      sortOrder: r.sortOrder,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    }));
  }
  async replaceSpecifications(productId: string, data: ReplaceSpecificationsDto) {
    const rows = await this.repo.replaceSpecifications(
      productId,
      (data.rows ?? []).map((r) => ({
        key: r.key,
        value: r.value,
        sortOrder: r.sortOrder,
        group: r.group,
      })),
    );
    this.lifecycle.emit('product.updated', productId);
    void this.intelligence.compute(productId);
    return rows;
  }
  async setProductCollections(productId: string, collectionIds: string[]) {
    const result = await this.repo.setProductCollections(productId, collectionIds);
    this.lifecycle.emit('product.updated', productId);
    return result;
  }
  seo(productId: string) {
    return this.repo.getSeo(productId);
  }
  async upsertSeo(productId: string, data: UpsertSeoDto) {
    const patch = pickDefined(data);
    const row = await this.repo.upsertSeo(productId, patch as never);
    await this.dualWrite.syncSeoToProduct(productId, {
      metaTitle: data.metaTitle,
      metaDescription: data.metaDescription,
      canonicalUrl: data.canonicalUrl,
      ogImageUrl: data.ogImageUrl,
    });
    this.lifecycle.emit('seo.updated', productId);
    void this.intelligence.compute(productId);
    return row;
  }
  gifting(productId: string) {
    return this.repo.getGifting(productId);
  }
  async upsertGifting(productId: string, data: UpsertGiftingDto) {
    const row = await this.repo.upsertGifting(productId, pickDefined(data) as never);
    this.lifecycle.emit('product.updated', productId);
    return row;
  }
  searchMeta(productId: string) {
    return this.repo.getSearchMeta(productId);
  }
  async upsertSearchMeta(productId: string, data: UpsertSearchMetaDto) {
    // Partial: an omitted list is left untouched; an empty list clears it.
    const patch = pickDefined({
      ...data,
      synonyms: normalizeKeywordList(data.synonyms),
      keywords: normalizeKeywordList(data.keywords),
      hiddenKeywords: normalizeKeywordList(data.hiddenKeywords),
    });
    const row = await this.repo.upsertSearchMeta(productId, patch as never);
    this.lifecycle.emit('product.updated', productId);
    void this.intelligence.compute(productId);
    return row;
  }
  attributeValues(productId: string) {
    return this.repo.getAttributeValuesForProduct(productId);
  }
  async saveAttributeValue(productId: string, body: SaveAttributeValueDto) {
    const row = await this.repo.upsertAttributeValue(productId, body.attributeId, body.locale ?? 'en', {
      valueText: body.valueText,
      valueNumber: body.valueNumber,
      valueBoolean: body.valueBoolean,
      valueJson: body.valueJson,
    });
    this.lifecycle.emit('attributes.updated', productId);
    return row;
  }
  activity(productId: string) {
    return this.repo.getActivity(productId);
  }

  computeIntelligence(productId: string) {
    return this.intelligence.compute(productId);
  }
  intelligenceFor(productId: string) {
    return this.repo.getIntelligence(productId);
  }

  preview(productId: string, viewport: 'desktop' | 'mobile' = 'desktop') {
    return this.assembler.preview(productId, viewport);
  }

  /** Public ProductView v1 — never includes costPrice */
  assembleView(productId: string) {
    return this.assembler.assemble(productId, { includeCost: false });
  }
}
