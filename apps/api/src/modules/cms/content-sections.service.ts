import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  createContentSectionSchema,
  updateContentSectionSchema,
  contentSectionItemSchema,
  updateContentSectionItemSchema,
  reorderContentSectionsSchema,
  createAgeGroupSchema,
  updateAgeGroupSchema,
  SECTION_TYPES,
  SECTION_PLACEMENTS,
  DESTINATION_TYPES,
  type ContentSectionDto,
  type ContentSectionItemDto,
  type AgeGroupDto,
} from '@repo/types';
import { slugify } from '@repo/utils';
import { ContentSectionsRepository } from './content-sections.repository';

// ─── URL resolver ─────────────────────────────────────────────────────────────

const BASE_URL = '';

function resolveDestinationUrl(
  destinationType: string | null | undefined,
  destinationId: string | null | undefined,
  customUrl: string | null | undefined,
  destinationSlug?: string | null,
): string | null {
  if (!destinationType) return customUrl ?? null;

  switch (destinationType) {
    case 'category':
      return destinationSlug ? `/categories/${destinationSlug}` : null;
    case 'subcategory':
      return destinationSlug ? `/categories/${destinationSlug}` : null;
    case 'collection':
      return destinationSlug ? `/collections/${destinationSlug}` : null;
    case 'brand':
      return destinationSlug ? `/brands/${destinationSlug}` : null;
    case 'age_group':
      return destinationSlug ? `/explore/age/${destinationSlug}` : null;
    case 'product':
      return destinationSlug ? `/products/${destinationSlug}` : null;
    case 'search':
      return customUrl ? `/search?q=${encodeURIComponent(customUrl)}` : '/search';
    case 'campaign':
      return customUrl ?? (destinationSlug ? `/collections/${destinationSlug}` : null);
    case 'internal_url':
      return customUrl ?? null;
    case 'external_url': {
      if (!customUrl) return null;
      try {
        const u = new URL(customUrl);
        if (!['https:', 'http:'].includes(u.protocol)) return null;
        return customUrl;
      } catch {
        return null;
      }
    }
    default:
      return customUrl ?? null;
  }
}

// ─── Mappers ─────────────────────────────────────────────────────────────────

function mapAgeGroup(row: Record<string, unknown>): AgeGroupDto {
  const meta = (row['metadata'] as Record<string, unknown>) ?? {};
  return {
    id: row['id'] as string,
    name: row['name'] as string,
    slug: row['slug'] as string,
    imageUrl: (row['imageUrl'] as string | null) ?? null,
    mobileImageUrl: (meta['mobileImageUrl'] as string | null) ?? null,
    description: (row['description'] as string | null) ?? null,
    sortOrder: (row['sortOrder'] as number) ?? 0,
    isActive: Boolean(row['isActive']),
    minAge: (meta['minAge'] as number | null) ?? null,
    maxAge: (meta['maxAge'] as number | null) ?? null,
    unit: (meta['unit'] as 'months' | 'years' | null) ?? null,
    seoTitle: (row['seoTitle'] as string | null) ?? null,
    seoDescription: (row['seoDescription'] as string | null) ?? null,
    canonicalPath: (row['canonicalPath'] as string | null) ?? `/explore/age/${row['slug'] as string}`,
  };
}

function mapItem(row: Record<string, unknown>, resolvedUrl: string | null): ContentSectionItemDto {
  return {
    id: row['id'] as string,
    sectionId: row['sectionId'] as string,
    title: (row['title'] as string | null) ?? null,
    subtitle: (row['subtitle'] as string | null) ?? null,
    badge: (row['badge'] as string | null) ?? null,
    imageUrl: (row['imageUrl'] as string | null) ?? null,
    mobileImageUrl: (row['mobileImageUrl'] as string | null) ?? null,
    imageAssetId: (row['imageAssetId'] as string | null) ?? null,
    mobileImageAssetId: (row['mobileImageAssetId'] as string | null) ?? null,
    destinationType: (row['destinationType'] as string | null) ?? null,
    destinationId: (row['destinationId'] as string | null) ?? null,
    customUrl: (row['customUrl'] as string | null) ?? null,
    resolvedUrl,
    openInNewTab: Boolean(row['openInNewTab']),
    sortOrder: (row['sortOrder'] as number) ?? 0,
    isActive: Boolean(row['isActive'] ?? true),
    metadata: (row['metadata'] as Record<string, unknown>) ?? {},
  };
}

function mapSection(
  row: Record<string, unknown>,
  items: ContentSectionItemDto[],
): ContentSectionDto {
  return {
    id: row['id'] as string,
    name: row['name'] as string,
    slug: row['slug'] as string,
    type: row['type'] as string,
    title: (row['title'] as string | null) ?? null,
    subtitle: (row['subtitle'] as string | null) ?? null,
    description: (row['description'] as string | null) ?? null,
    placement: (row['placement'] as string) ?? 'homepage',
    status: (row['status'] as string) ?? 'draft',
    sortOrder: (row['sortOrder'] as number) ?? 0,
    startAt: row['startAt'] ? (row['startAt'] as Date).toISOString() : null,
    endAt: row['endAt'] ? (row['endAt'] as Date).toISOString() : null,
    config: (row['config'] as Record<string, unknown>) ?? {},
    backgroundStyle: (row['backgroundStyle'] as Record<string, unknown>) ?? {},
    items,
    itemCount: items.length,
    createdAt: row['createdAt'] ? (row['createdAt'] as Date).toISOString() : undefined,
    updatedAt: row['updatedAt'] ? (row['updatedAt'] as Date).toISOString() : undefined,
  };
}

// ─── Service ──────────────────────────────────────────────────────────────────

@Injectable()
export class ContentSectionsService {
  constructor(private readonly repo: ContentSectionsRepository) {}

  // ─── Public ───────────────────────────────────────────────────────────────

  async getPublicSections(placement = 'homepage'): Promise<ContentSectionDto[]> {
    const sections = await this.repo.listPublicSections(placement);
    return Promise.all(sections.map((s) => this.enrichSection(s as Record<string, unknown>)));
  }

  async getPublicAgeGroups(): Promise<AgeGroupDto[]> {
    const rows = await this.repo.listAgeGroups(true);
    return rows.map((r) => mapAgeGroup(r as Record<string, unknown>));
  }

  async getAgeGroupBySlug(slug: string): Promise<AgeGroupDto> {
    const row = await this.repo.getAgeGroupBySlug(slug);
    if (!row) throw new NotFoundException(`Age group '${slug}' not found`);
    const ag = mapAgeGroup(row as Record<string, unknown>);
    if (!ag.isActive) throw new NotFoundException(`Age group '${slug}' not found`);
    return ag;
  }

  // ─── Admin Sections ───────────────────────────────────────────────────────

  async listSections(opts: { placement?: string; status?: string; q?: string } = {}) {
    const sections = await this.repo.listSections(opts);
    return Promise.all(sections.map((s) => this.enrichSection(s as Record<string, unknown>)));
  }

  async getSection(id: string): Promise<ContentSectionDto> {
    const section = await this.repo.getSectionById(id);
    if (!section) throw new NotFoundException(`Section ${id} not found`);
    return this.enrichSection(section as Record<string, unknown>);
  }

  async createSection(body: unknown): Promise<ContentSectionDto> {
    const data = createContentSectionSchema.parse(body);
    const slug = data.slug ?? slugify(data.name);

    const existing = await this.repo.getSectionBySlug(slug);
    if (existing) throw new ConflictException(`Section slug '${slug}' already exists`);

    const row = await this.repo.createSection({
      name: data.name,
      slug,
      type: data.type,
      title: data.title ?? null,
      subtitle: data.subtitle ?? null,
      description: data.description ?? null,
      placement: data.placement,
      status: data.status,
      sortOrder: data.sortOrder,
      startAt: data.startAt ?? null,
      endAt: data.endAt ?? null,
      config: (data.config as Record<string, unknown>) ?? {},
      backgroundStyle: (data.backgroundStyle as Record<string, unknown>) ?? {},
    });

    return this.enrichSection(row as Record<string, unknown>);
  }

  async updateSection(id: string, body: unknown): Promise<ContentSectionDto> {
    await this.getSection(id);
    const data = updateContentSectionSchema.parse(body);

    const updateData: Record<string, unknown> = {};
    if (data.name !== undefined) updateData['name'] = data.name;
    if (data.slug !== undefined) updateData['slug'] = data.slug;
    if (data.type !== undefined) updateData['type'] = data.type;
    if (data.title !== undefined) updateData['title'] = data.title;
    if (data.subtitle !== undefined) updateData['subtitle'] = data.subtitle;
    if (data.description !== undefined) updateData['description'] = data.description;
    if (data.placement !== undefined) updateData['placement'] = data.placement;
    if (data.status !== undefined) updateData['status'] = data.status;
    if (data.sortOrder !== undefined) updateData['sortOrder'] = data.sortOrder;
    if (data.startAt !== undefined) updateData['startAt'] = data.startAt;
    if (data.endAt !== undefined) updateData['endAt'] = data.endAt;
    if (data.config !== undefined) updateData['config'] = data.config;
    if (data.backgroundStyle !== undefined) updateData['backgroundStyle'] = data.backgroundStyle;

    const updated = await this.repo.updateSection(id, updateData as never);
    return this.enrichSection(updated as Record<string, unknown>);
  }

  async publishSection(id: string): Promise<ContentSectionDto> {
    const section = await this.getSection(id);
    const now = new Date();
    let status: string = 'published';
    if (section.startAt && new Date(section.startAt) > now) {
      status = 'scheduled';
    }
    const updated = await this.repo.updateSection(id, { status } as never);
    return this.enrichSection(updated as Record<string, unknown>);
  }

  async unpublishSection(id: string): Promise<ContentSectionDto> {
    await this.getSection(id);
    const updated = await this.repo.updateSection(id, { status: 'disabled' } as never);
    return this.enrichSection(updated as Record<string, unknown>);
  }

  async deleteSection(id: string) {
    await this.getSection(id);
    await this.repo.softDeleteSection(id);
    return { success: true };
  }

  async duplicateSection(id: string): Promise<ContentSectionDto> {
    const original = await this.getSection(id);
    const newSlug = `${original.slug}-copy-${Date.now().toString(36)}`;
    const row = await this.repo.createSection({
      name: `${original.name} (Copy)`,
      slug: newSlug,
      type: original.type as never,
      title: original.title,
      subtitle: original.subtitle,
      description: original.description,
      placement: original.placement as never,
      status: 'draft',
      sortOrder: original.sortOrder + 1,
      startAt: null,
      endAt: null,
      config: original.config as Record<string, unknown>,
      backgroundStyle: original.backgroundStyle as Record<string, unknown>,
    });

    const newSection = await this.enrichSection(row as Record<string, unknown>);

    for (const item of original.items) {
      await this.repo.createItem({
        sectionId: newSection.id,
        title: item.title,
        subtitle: item.subtitle,
        badge: item.badge,
        imageUrl: item.imageUrl,
        mobileImageUrl: item.mobileImageUrl,
        imageAssetId: item.imageAssetId,
        mobileImageAssetId: item.mobileImageAssetId,
        destinationType: item.destinationType as never,
        destinationId: item.destinationId,
        customUrl: item.customUrl,
        openInNewTab: item.openInNewTab,
        sortOrder: item.sortOrder,
        isActive: item.isActive,
        metadata: item.metadata as Record<string, unknown>,
      });
    }

    return this.getSection(newSection.id);
  }

  async reorderSections(ids: string[]) {
    const data = reorderContentSectionsSchema.parse({ ids });
    await this.repo.reorderSections(data.ids);
    return { success: true };
  }

  // ─── Admin Items ──────────────────────────────────────────────────────────

  async listItems(sectionId: string) {
    await this.getSection(sectionId);
    const rows = await this.repo.listSectionItems(sectionId);
    return rows.map((r) => mapItem(r as Record<string, unknown>, resolveDestinationUrl(
      (r as Record<string, unknown>)['destinationType'] as string,
      (r as Record<string, unknown>)['destinationId'] as string,
      (r as Record<string, unknown>)['customUrl'] as string,
    )));
  }

  async addItem(sectionId: string, body: unknown): Promise<ContentSectionItemDto> {
    const section = await this.getSection(sectionId);
    const data = contentSectionItemSchema.parse(body);
    this.validateItemDestination(data);
    await this.validateItemImage(section['type'] as string, data);

    const row = await this.repo.createItem({
      sectionId,
      title: data.title ?? null,
      subtitle: data.subtitle ?? null,
      badge: data.badge ?? null,
      imageUrl: data.imageUrl ?? null,
      mobileImageUrl: data.mobileImageUrl ?? null,
      imageAssetId: data.imageAssetId ?? null,
      mobileImageAssetId: data.mobileImageAssetId ?? null,
      destinationType: (data.destinationType as never) ?? null,
      destinationId: data.destinationId ?? null,
      customUrl: data.customUrl ?? null,
      openInNewTab: data.openInNewTab,
      sortOrder: data.sortOrder,
      isActive: data.isActive,
      metadata: (data.metadata as Record<string, unknown>) ?? {},
    });

    return mapItem(row as Record<string, unknown>, resolveDestinationUrl(
      row.destinationType, row.destinationId, row.customUrl,
    ));
  }

  async updateItem(sectionId: string, itemId: string, body: unknown): Promise<ContentSectionItemDto> {
    const section = await this.getSection(sectionId);
    const item = await this.repo.getItemById(itemId);
    if (!item || (item as Record<string, unknown>)['sectionId'] !== sectionId) {
      throw new NotFoundException(`Item ${itemId} not found in section ${sectionId}`);
    }

    const data = updateContentSectionItemSchema.parse(body);
    this.validateItemDestination(data);
    await this.validateItemImage(section['type'] as string, data);

    const updated = await this.repo.updateItem(itemId, data as never);
    return mapItem(updated as Record<string, unknown>, resolveDestinationUrl(
      (updated as Record<string, unknown>)['destinationType'] as string,
      (updated as Record<string, unknown>)['destinationId'] as string,
      (updated as Record<string, unknown>)['customUrl'] as string,
    ));
  }

  async deleteItem(sectionId: string, itemId: string) {
    await this.getSection(sectionId);
    await this.repo.deleteItem(itemId);
    return { success: true };
  }

  async reorderItems(sectionId: string, ids: string[]) {
    await this.getSection(sectionId);
    await this.repo.reorderItems(sectionId, ids);
    return { success: true };
  }

  // ─── Age Groups ───────────────────────────────────────────────────────────

  async listAgeGroupsAdmin(): Promise<AgeGroupDto[]> {
    const rows = await this.repo.listAgeGroups(false);
    return rows.map((r) => mapAgeGroup(r as Record<string, unknown>));
  }

  async createAgeGroup(body: unknown): Promise<AgeGroupDto> {
    const data = createAgeGroupSchema.parse(body);
    const slug = slugify(data.name);

    const existing = await this.repo.getAgeGroupBySlug(slug);
    if (existing) throw new ConflictException(`Age group slug '${slug}' already exists`);

    const metadata: Record<string, unknown> = {};
    if (data.minAge !== undefined && data.minAge !== null) metadata['minAge'] = data.minAge;
    if (data.maxAge !== undefined && data.maxAge !== null) metadata['maxAge'] = data.maxAge;
    if (data.unit) metadata['unit'] = data.unit;
    if (data.mobileImageUrl) metadata['mobileImageUrl'] = data.mobileImageUrl;

    const row = await this.repo.createAgeGroup({
      name: data.name,
      slug,
      imageUrl: data.imageUrl ?? null,
      description: data.description ?? null,
      sortOrder: data.sortOrder,
      isActive: data.isActive,
      seoTitle: data.seoTitle ?? null,
      seoDescription: data.seoDescription ?? null,
      canonicalPath: `/explore/age/${slug}`,
      heroTitle: data.name,
      metadata,
    });

    return mapAgeGroup(row as Record<string, unknown>);
  }

  async updateAgeGroup(id: string, body: unknown): Promise<AgeGroupDto> {
    const existing = await this.repo.getAgeGroupById(id);
    if (!existing) throw new NotFoundException(`Age group ${id} not found`);

    const data = updateAgeGroupSchema.parse(body);
    const currentMeta = ((existing as Record<string, unknown>)['metadata'] as Record<string, unknown>) ?? {};
    const metadata: Record<string, unknown> = { ...currentMeta };
    if (data.minAge !== undefined) metadata['minAge'] = data.minAge;
    if (data.maxAge !== undefined) metadata['maxAge'] = data.maxAge;
    if (data.unit !== undefined) metadata['unit'] = data.unit;
    if (data.mobileImageUrl !== undefined) metadata['mobileImageUrl'] = data.mobileImageUrl;

    const updated = await this.repo.updateAgeGroup(id, {
      name: data.name,
      imageUrl: data.imageUrl,
      description: data.description,
      sortOrder: data.sortOrder,
      isActive: data.isActive,
      seoTitle: data.seoTitle,
      seoDescription: data.seoDescription,
      metadata,
    } as never);

    return mapAgeGroup(updated as Record<string, unknown>);
  }

  async deleteAgeGroup(id: string) {
    const existing = await this.repo.getAgeGroupById(id);
    if (!existing) throw new NotFoundException(`Age group ${id} not found`);
    await this.repo.deleteAgeGroup(id);
    return { success: true };
  }

  async reorderAgeGroups(ids: string[]) {
    await this.repo.reorderAgeGroups(ids);
    return { success: true };
  }

  // ─── Private helpers ──────────────────────────────────────────────────────

  private async enrichSection(row: Record<string, unknown>): Promise<ContentSectionDto> {
    const items = await this.repo.listActiveSectionItems(row['id'] as string);
    const mappedItems = items.map((item) =>
      mapItem(item as Record<string, unknown>, resolveDestinationUrl(
        (item as Record<string, unknown>)['destinationType'] as string,
        (item as Record<string, unknown>)['destinationId'] as string,
        (item as Record<string, unknown>)['customUrl'] as string,
      )),
    );
    return mapSection(row, mappedItems);
  }

  private validateItemDestination(data: Record<string, unknown>) {
    const destType = data['destinationType'] as string | null | undefined;
    const customUrl = data['customUrl'] as string | null | undefined;
    const destId = data['destinationId'] as string | null | undefined;

    if (!destType || destType === 'none') {
      return;
    }

    const urlTypes = ['internal_url', 'external_url', 'search'];
    if (urlTypes.includes(destType)) {
      if (!customUrl) {
        throw new BadRequestException({
          message: ['URL or search query is required'],
          details: [{ field: 'customUrl', message: 'URL or search query is required for this destination type' }],
        });
      }
      if (destType === 'external_url') {
        try {
          const u = new URL(customUrl);
          if (!['https:', 'http:'].includes(u.protocol)) {
             throw new Error();
          }
        } catch {
          throw new BadRequestException({
            message: ['Invalid external URL'],
            details: [{ field: 'customUrl', message: 'External URLs must be valid and use http or https protocol' }]
          });
        }
      }
    } else {
      if (!destId) {
        throw new BadRequestException({
          message: ['Destination ID is required'],
          details: [{ field: 'destinationId', message: 'Destination selection is required' }],
        });
      }
    }
  }

  private async validateItemImage(sectionType: string, data: Record<string, unknown>) {
    if (sectionType === 'FLASH_SALE') {
      if (data['imageAssetId']) {
        const asset = await this.repo.getMediaAsset(data['imageAssetId'] as string);
        if (asset) {
          if (Number(asset.sizeBytes ?? 0) > 1048576) {
            throw new BadRequestException({
              message: ['Image file size exceeds 1 MB limit'],
              details: [{ field: 'imageUrl', message: 'Flash Sale images must be 1 MB or smaller.' }]
            });
          }
          if (asset.width && asset.height) {
            const ratio = asset.width / asset.height;
            // Target is 8:3 (2.666). Allow a reasonable tolerance, e.g., 2.3 to 3.0
            if (ratio < 2.3 || ratio > 3.0) {
              throw new BadRequestException({
                message: ['Image aspect ratio is invalid'],
                details: [{ field: 'imageUrl', message: 'Flash Sale images should be approximately 8:3 (e.g. 1280x480).' }]
              });
            }
          }
        }
      }

      if (data['mobileImageAssetId']) {
        const asset = await this.repo.getMediaAsset(data['mobileImageAssetId'] as string);
        if (asset) {
          if (Number(asset.sizeBytes ?? 0) > 838860) { // 800 KB
            throw new BadRequestException({
              message: ['Mobile image file size exceeds 800 KB limit'],
              details: [{ field: 'mobileImageUrl', message: 'Flash Sale mobile images must be 800 KB or smaller.' }]
            });
          }
          if (asset.width && asset.height) {
            const ratio = asset.width / asset.height;
            // Target is 2:1 (2.0). Allow tolerance e.g. 1.8 to 2.2
            if (ratio < 1.8 || ratio > 2.2) {
              throw new BadRequestException({
                message: ['Mobile image aspect ratio is invalid'],
                details: [{ field: 'mobileImageUrl', message: 'Flash Sale mobile images should be approximately 2:1 (e.g. 800x400).' }]
              });
            }
          }
        }
      }
    }
  }
}
