import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  createBannerItemSchema,
  createBannerSlotSchema,
  DEFAULT_SLIDER_SETTINGS,
  reorderBannerItemsSchema,
  updateBannerItemSchema,
  updateBannerSlotSchema,
  type BannerItemDto,
  type BannerSlotDto,
  type HomepageBannersPayload,
} from '@repo/types';
import { SettingsService } from '../settings/settings.service';
import { CmsAnalyticsService } from './engines/cms-analytics.service';
import { CmsCacheInvalidationService } from './engines/cms-cache-invalidation.service';
import { BannerSlotsRepository } from './banner-slots.repository';

type SlotRow = Awaited<ReturnType<BannerSlotsRepository['getSlot']>>[number];
type ItemRow = Awaited<ReturnType<BannerSlotsRepository['getItem']>>[number];

export interface BannerAudienceContext {
  isLoggedIn?: boolean;
  country?: string | null;
  device?: 'desktop' | 'tablet' | 'mobile';
}

@Injectable()
export class BannerSlotsService {
  constructor(
    private readonly repo: BannerSlotsRepository,
    private readonly settings: SettingsService,
    private readonly analytics: CmsAnalyticsService,
    private readonly cache: CmsCacheInvalidationService,
  ) {}

  private bump(reason: string) {
    void this.cache.invalidateContent(reason);
  }

  private mapItem(row: ItemRow): BannerItemDto {
    return {
      id: row.id,
      slotId: row.slotId,
      title: row.title,
      subtitle: row.subtitle,
      description: row.description,
      badge: row.badge,
      offerTag: row.offerTag,
      discountLabel: row.discountLabel,
      desktopImageUrl: row.desktopImageUrl,
      tabletImageUrl: row.tabletImageUrl,
      mobileImageUrl: row.mobileImageUrl,
      desktopAssetId: row.desktopAssetId,
      tabletAssetId: row.tabletAssetId,
      mobileAssetId: row.mobileAssetId,
      button1Text: row.button1Text,
      button1Link: row.button1Link,
      button2Text: row.button2Text,
      button2Link: row.button2Link,
      linkType: row.linkType,
      linkTargetId: row.linkTargetId,
      linkUrl: row.linkUrl,
      openInNewTab: row.openInNewTab,
      textColor: row.textColor,
      overlayColor: row.overlayColor,
      overlayOpacity: row.overlayOpacity != null ? Number(row.overlayOpacity) : null,
      textAlign: row.textAlign,
      verticalAlign: row.verticalAlign,
      ctaStyle: row.ctaStyle,
      animation: row.animation,
      sortOrder: row.sortOrder,
      status: row.status,
      startsAt: row.startsAt ? row.startsAt.toISOString() : null,
      endsAt: row.endsAt ? row.endsAt.toISOString() : null,
      impressionCount: row.impressionCount,
      clickCount: row.clickCount,
    };
  }

  private mapSlot(row: SlotRow, items: ItemRow[]): BannerSlotDto {
    return {
      id: row.id,
      name: row.name,
      position: row.position,
      customPosition: row.customPosition,
      layout: row.layout,
      priority: row.priority,
      sortOrder: row.sortOrder,
      status: row.status,
      enableTrainSync: row.enableTrainSync,
      delayAfterTrainMs: row.delayAfterTrainMs,
      sliderSettings: (row.sliderSettings as Record<string, unknown>) ?? {},
      deviceVisibility: (row.deviceVisibility as Record<string, unknown>) ?? {
        desktop: true,
        tablet: true,
        mobile: true,
      },
      displayRules: (row.displayRules as Record<string, unknown>) ?? {},
      items: items.map((i) => this.mapItem(i)),
      itemCount: items.length,
      createdAt: row.createdAt?.toISOString?.() ?? undefined,
      updatedAt: row.updatedAt?.toISOString?.() ?? undefined,
    };
  }

  private isItemScheduled(item: ItemRow, now = new Date()) {
    if (item.startsAt && item.startsAt > now) return false;
    if (item.endsAt && item.endsAt < now) return false;
    return true;
  }

  private matchesDisplayRules(slot: SlotRow, ctx?: BannerAudienceContext) {
    const rules = (slot.displayRules ?? {}) as {
      country?: string[];
      userType?: 'all' | 'guest' | 'logged_in';
    };
    const visibility = (slot.deviceVisibility ?? {
      desktop: true,
      tablet: true,
      mobile: true,
    }) as { desktop?: boolean; tablet?: boolean; mobile?: boolean };

    if (ctx?.device) {
      if (visibility[ctx.device] === false) return false;
    }

    const userType = rules.userType ?? 'all';
    if (userType === 'guest' && ctx?.isLoggedIn) return false;
    if (userType === 'logged_in' && !ctx?.isLoggedIn) return false;

    if (rules.country?.length && ctx?.country) {
      if (!rules.country.map((c) => c.toUpperCase()).includes(ctx.country.toUpperCase())) {
        return false;
      }
    }

    return true;
  }

  async listSlots(q?: string) {
    const slots = await this.repo.listSlots(q);
    const items = await this.repo.listItemsForSlots(slots.map((s) => s.id));
    const bySlot = new Map<string, ItemRow[]>();
    for (const item of items) {
      const list = bySlot.get(item.slotId) ?? [];
      list.push(item);
      bySlot.set(item.slotId, list);
    }
    return slots.map((s) => this.mapSlot(s, bySlot.get(s.id) ?? []));
  }

  async getSlot(id: string) {
    const [slot] = await this.repo.getSlot(id);
    if (!slot) throw new NotFoundException('Banner slot not found');
    const items = await this.repo.listItemsForSlot(id);
    return this.mapSlot(slot, items);
  }

  async createSlot(body: unknown) {
    const parsed = createBannerSlotSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const data = parsed.data;
    const [row] = await this.repo.createSlot({
      name: data.name,
      position: data.position,
      customPosition: data.customPosition ?? null,
      layout: data.layout,
      priority: data.priority,
      sortOrder: data.sortOrder,
      status: data.status,
      enableTrainSync: data.enableTrainSync,
      delayAfterTrainMs: data.delayAfterTrainMs,
      sliderSettings: { ...DEFAULT_SLIDER_SETTINGS, ...(data.sliderSettings ?? {}) },
      deviceVisibility: {
        desktop: true,
        tablet: true,
        mobile: true,
        ...(data.deviceVisibility ?? {}),
      },
      displayRules: { userType: 'all', ...(data.displayRules ?? {}) },
    });
    this.bump('create_banner_slot');
    return this.mapSlot(row!, []);
  }

  async updateSlot(id: string, body: unknown) {
    const parsed = updateBannerSlotSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const data = parsed.data;
    const patch: Record<string, unknown> = { ...data };
    if (data.sliderSettings) {
      const [existing] = await this.repo.getSlot(id);
      if (!existing) throw new NotFoundException('Banner slot not found');
      patch.sliderSettings = {
        ...DEFAULT_SLIDER_SETTINGS,
        ...(existing.sliderSettings as object),
        ...data.sliderSettings,
      };
    }
    if (data.deviceVisibility) {
      const [existing] = await this.repo.getSlot(id);
      if (!existing) throw new NotFoundException('Banner slot not found');
      patch.deviceVisibility = {
        ...(existing.deviceVisibility as object),
        ...data.deviceVisibility,
      };
    }
    if (data.displayRules) {
      const [existing] = await this.repo.getSlot(id);
      if (!existing) throw new NotFoundException('Banner slot not found');
      patch.displayRules = {
        ...(existing.displayRules as object),
        ...data.displayRules,
      };
    }
    const [row] = await this.repo.updateSlot(id, patch as never);
    if (!row) throw new NotFoundException('Banner slot not found');
    const items = await this.repo.listItemsForSlot(id);
    this.bump('update_banner_slot');
    return this.mapSlot(row, items);
  }

  async deleteSlot(id: string) {
    await this.repo.softDeleteItemsForSlot(id);
    const [row] = await this.repo.softDeleteSlot(id);
    if (!row) throw new NotFoundException('Banner slot not found');
    this.bump('delete_banner_slot');
    return { id: row.id };
  }

  async duplicateSlot(id: string) {
    const source = await this.getSlot(id);
    const [slot] = await this.repo.createSlot({
      name: `${source.name} (Copy)`,
      position: source.position,
      customPosition: source.customPosition,
      layout: source.layout,
      priority: source.priority,
      sortOrder: source.sortOrder + 1,
      status: 'inactive',
      enableTrainSync: source.enableTrainSync,
      delayAfterTrainMs: source.delayAfterTrainMs,
      sliderSettings: source.sliderSettings,
      deviceVisibility: source.deviceVisibility,
      displayRules: source.displayRules,
    });
    if (!slot) throw new BadRequestException('Failed to duplicate slot');
    if (source.items.length) {
      await this.repo.createItems(
        source.items.map((item) => ({
          slotId: slot.id,
          title: item.title,
          subtitle: item.subtitle,
          description: item.description,
          badge: item.badge,
          offerTag: item.offerTag,
          discountLabel: item.discountLabel,
          desktopImageUrl: item.desktopImageUrl,
          tabletImageUrl: item.tabletImageUrl,
          mobileImageUrl: item.mobileImageUrl,
          desktopAssetId: item.desktopAssetId,
          tabletAssetId: item.tabletAssetId,
          mobileAssetId: item.mobileAssetId,
          button1Text: item.button1Text,
          button1Link: item.button1Link,
          button2Text: item.button2Text,
          button2Link: item.button2Link,
          linkType: item.linkType,
          linkTargetId: item.linkTargetId,
          linkUrl: item.linkUrl,
          openInNewTab: item.openInNewTab,
          textColor: item.textColor,
          overlayColor: item.overlayColor,
          overlayOpacity: item.overlayOpacity != null ? String(item.overlayOpacity) : null,
          textAlign: item.textAlign,
          verticalAlign: item.verticalAlign,
          ctaStyle: item.ctaStyle,
          animation: item.animation,
          sortOrder: item.sortOrder,
          status: item.status,
          startsAt: item.startsAt ? new Date(item.startsAt) : null,
          endsAt: item.endsAt ? new Date(item.endsAt) : null,
        })),
      );
    }
    this.bump('duplicate_banner_slot');
    return this.getSlot(slot.id);
  }

  async createItem(slotId: string, body: unknown) {
    const [slot] = await this.repo.getSlot(slotId);
    if (!slot) throw new NotFoundException('Banner slot not found');
    // Server-side enforcement, not just the admin UI's "Add item" button —
    // a direct API call must not be able to bypass the hero-slide cap.
    if (slot.position === 'hero') {
      const existing = await this.repo.listItemsForSlot(slotId);
      if (existing.length >= 7) {
        throw new BadRequestException('Hero banners are capped at 7 slides');
      }
    }
    const parsed = createBannerItemSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const data = parsed.data;
    const [row] = await this.repo.createItem({
      slotId,
      title: data.title ?? null,
      subtitle: data.subtitle ?? null,
      description: data.description ?? null,
      badge: data.badge ?? null,
      offerTag: data.offerTag ?? null,
      discountLabel: data.discountLabel ?? null,
      desktopImageUrl: data.desktopImageUrl,
      tabletImageUrl: data.tabletImageUrl ?? null,
      mobileImageUrl: data.mobileImageUrl ?? null,
      desktopAssetId: data.desktopAssetId ?? null,
      tabletAssetId: data.tabletAssetId ?? null,
      mobileAssetId: data.mobileAssetId ?? null,
      button1Text: data.button1Text ?? null,
      button1Link: data.button1Link ?? null,
      button2Text: data.button2Text ?? null,
      button2Link: data.button2Link ?? null,
      linkType: data.linkType,
      linkTargetId: data.linkTargetId ?? null,
      linkUrl: data.linkUrl ?? null,
      openInNewTab: data.openInNewTab,
      textColor: data.textColor ?? null,
      overlayColor: data.overlayColor ?? null,
      overlayOpacity: data.overlayOpacity != null ? String(data.overlayOpacity) : null,
      textAlign: data.textAlign,
      verticalAlign: data.verticalAlign,
      ctaStyle: data.ctaStyle,
      animation: data.animation,
      sortOrder: data.sortOrder,
      status: data.status,
      startsAt: data.startsAt ?? null,
      endsAt: data.endsAt ?? null,
    });
    this.bump('create_banner_item');
    return this.mapItem(row!);
  }

  async updateItem(slotId: string, itemId: string, body: unknown) {
    const [existing] = await this.repo.getItem(itemId);
    if (!existing || existing.slotId !== slotId) throw new NotFoundException('Banner item not found');
    const parsed = updateBannerItemSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const data = parsed.data;
    const patch: Record<string, unknown> = { ...data };
    if (data.overlayOpacity !== undefined) {
      patch.overlayOpacity = data.overlayOpacity != null ? String(data.overlayOpacity) : null;
    }
    const [row] = await this.repo.updateItem(itemId, patch as never);
    if (!row) throw new NotFoundException('Banner item not found');
    this.bump('update_banner_item');
    return this.mapItem(row);
  }

  async deleteItem(slotId: string, itemId: string) {
    const [existing] = await this.repo.getItem(itemId);
    if (!existing || existing.slotId !== slotId) throw new NotFoundException('Banner item not found');
    const [row] = await this.repo.softDeleteItem(itemId);
    this.bump('delete_banner_item');
    return { id: row!.id };
  }

  async reorderItems(slotId: string, body: unknown) {
    const [slot] = await this.repo.getSlot(slotId);
    if (!slot) throw new NotFoundException('Banner slot not found');
    const parsed = reorderBannerItemsSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const items = await this.repo.reorderItems(slotId, parsed.data.itemIds);
    this.bump('reorder_banner_items');
    return items.map((i) => this.mapItem(i));
  }

  async getHomepageBanners(ctx?: BannerAudienceContext): Promise<HomepageBannersPayload> {
    const [slots, publicSettings] = await Promise.all([
      this.repo.listActiveSlots(),
      this.settings.getPublicSettings() as Promise<Record<string, string>>,
    ]);

    const filteredSlots = slots.filter((s) => this.matchesDisplayRules(s, ctx));
    const items = await this.repo.listItemsForSlots(filteredSlots.map((s) => s.id));
    const now = new Date();
    const bySlot = new Map<string, ItemRow[]>();
    for (const item of items) {
      if (item.status !== 'active') continue;
      if (!this.isItemScheduled(item, now)) continue;
      const list = bySlot.get(item.slotId) ?? [];
      list.push(item);
      bySlot.set(item.slotId, list);
    }

    const mapped = filteredSlots
      .map((s) => this.mapSlot(s, bySlot.get(s.id) ?? []))
      .filter((s) => s.items.length > 0);

    const byPosition: Record<string, BannerSlotDto[]> = {};
    for (const slot of mapped) {
      const key = slot.position;
      if (!byPosition[key]) byPosition[key] = [];
      byPosition[key].push(slot);
    }

    const enabledRaw = publicSettings['homepage.trainAnimation.enabled'];
    const delayRaw = publicSettings['homepage.trainAnimation.defaultDelayMs'];

    return {
      slots: mapped,
      byPosition,
      trainAnimation: {
        enabled: enabledRaw !== 'false',
        defaultDelayMs: Number(delayRaw ?? 0) || 0,
      },
    };
  }

  async trackImpression(itemId: string, meta?: { path?: string; sessionId?: string; userId?: string }) {
    const [row] = await this.repo.incrementItemImpressions(itemId);
    if (!row) throw new NotFoundException('Banner item not found');
    this.analytics.track({
      entityType: 'banner_item',
      entityId: itemId,
      eventType: 'banner_impression',
      path: meta?.path,
      sessionId: meta?.sessionId,
      userId: meta?.userId,
      meta: { slotId: row.slotId },
    });
    return { id: itemId, impressionCount: row.impressionCount };
  }

  async trackClick(itemId: string, meta?: { path?: string; sessionId?: string; userId?: string }) {
    const [row] = await this.repo.incrementItemClicks(itemId);
    if (!row) throw new NotFoundException('Banner item not found');
    this.analytics.track({
      entityType: 'banner_item',
      entityId: itemId,
      eventType: 'banner_click',
      path: meta?.path,
      sessionId: meta?.sessionId,
      userId: meta?.userId,
      meta: { slotId: row.slotId },
    });
    return { id: itemId, clickCount: row.clickCount };
  }
}
