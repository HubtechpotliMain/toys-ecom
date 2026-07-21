import { Injectable } from '@nestjs/common';
import { CxRepository } from '../cx.repository';
import { CX_ENGAGEMENT_WEIGHTS, clampScore } from '../cx.constants';
import type { CxEventPayload } from '../events/cx-event.types';

@Injectable()
export class ProfileEngineService {
  constructor(private readonly repo: CxRepository) {}

  async getOrCreateProfile(userId?: string, guestId?: string) {
    if (userId) {
      const [existing] = await this.repo.findProfileByUser(userId);
      if (existing) return existing;
      const [loyalty] = await this.repo.findLoyalty(userId);
      const [created] = await this.repo.upsertProfile({
        userId,
        loyaltyTier: loyalty?.tier ?? 'bronze',
      });
      return created!;
    }
    if (guestId) {
      const [existing] = await this.repo.findProfileByGuest(guestId);
      if (existing) return existing;
      const [created] = await this.repo.upsertProfile({ guestId });
      return created!;
    }
    return null;
  }

  async getProfile(userId?: string, guestId?: string) {
    const profile = await this.getOrCreateProfile(userId, guestId);
    if (!profile) return null;

    const extras: Record<string, unknown> = {};
    if (userId) {
      const [prefs] = await this.repo.findPreferences(userId);
      const purchases = await this.repo.purchaseHistory(userId, 10);
      const [loyalty] = await this.repo.findLoyalty(userId);
      extras.preferences = prefs ?? null;
      extras.purchaseHistory = purchases;
      extras.loyalty = loyalty
        ? { balance: loyalty.balance, lifetimeEarned: loyalty.lifetimeEarned, tier: loyalty.tier }
        : null;
    }

    const browse = await this.repo.listBrowse({ userId, guestId, limit: 20 });
    const searches = await this.repo.listSearches({ userId, guestId, limit: 10 });

    return {
      ...profile,
      browsingHistory: browse,
      recentSearches: searches,
      ...extras,
    };
  }

  async updateProfile(
    identity: { userId?: string; guestId?: string },
    patch: {
      preferredCategoryIds?: string[];
      preferredBrandIds?: string[];
      ageGroups?: string[];
      favoriteThemes?: string[];
      priceMin?: string | null;
      priceMax?: string | null;
      language?: string;
      currency?: string;
      region?: string | null;
      consentPersonalization?: boolean;
      consentAnalytics?: boolean;
      consentMarketing?: boolean;
    },
  ) {
    await this.getOrCreateProfile(identity.userId, identity.guestId);
    const [updated] = await this.repo.upsertProfile({
      userId: identity.userId,
      guestId: identity.guestId,
      ...patch,
    });

    if (patch.consentPersonalization !== undefined) {
      await this.repo.insertConsentAudit({
        userId: identity.userId ?? null,
        guestId: identity.guestId ?? null,
        consentType: 'personalization',
        granted: patch.consentPersonalization,
      });
    }
    if (patch.consentMarketing !== undefined) {
      await this.repo.insertConsentAudit({
        userId: identity.userId ?? null,
        guestId: identity.guestId ?? null,
        consentType: 'marketing',
        granted: patch.consentMarketing,
      });
    }

    return updated;
  }

  /** Event-driven profile enrichment — never hardcode UI personalization here */
  async applyEvent(event: CxEventPayload) {
    const profile = await this.getOrCreateProfile(event.userId, event.guestId);
    if (!profile) return;

    const weight = CX_ENGAGEMENT_WEIGHTS[event.eventType] ?? 1;
    await this.repo.bumpEngagement(profile.id, weight);

    const payload = event.payload ?? {};
    const categoryId = typeof payload.categoryId === 'string' ? payload.categoryId : undefined;
    const brandId = typeof payload.brandId === 'string' ? payload.brandId : undefined;
    const ageGroup = typeof payload.ageGroup === 'string' ? payload.ageGroup : undefined;
    const theme = typeof payload.theme === 'string' ? payload.theme : undefined;

    const preferredCategoryIds = [...(profile.preferredCategoryIds as string[])];
    const preferredBrandIds = [...(profile.preferredBrandIds as string[])];
    const ageGroups = [...(profile.ageGroups as string[])];
    const favoriteThemes = [...(profile.favoriteThemes as string[])];

    let changed = false;
    if (categoryId && !preferredCategoryIds.includes(categoryId)) {
      preferredCategoryIds.unshift(categoryId);
      if (preferredCategoryIds.length > 20) preferredCategoryIds.pop();
      changed = true;
    }
    if (brandId && !preferredBrandIds.includes(brandId)) {
      preferredBrandIds.unshift(brandId);
      if (preferredBrandIds.length > 20) preferredBrandIds.pop();
      changed = true;
    }
    if (ageGroup && !ageGroups.includes(ageGroup)) {
      ageGroups.push(ageGroup);
      changed = true;
    }
    if (theme && !favoriteThemes.includes(theme)) {
      favoriteThemes.push(theme);
      changed = true;
    }

    if (event.eventType === 'product.viewed' || event.eventType === 'category.viewed') {
      const entityType =
        event.eventType === 'product.viewed'
          ? 'product'
          : event.eventType === 'category.viewed'
            ? 'category'
            : 'product';
      const entityId =
        (typeof payload.productId === 'string' && payload.productId) ||
        (typeof payload.categoryId === 'string' && payload.categoryId) ||
        (typeof payload.entityId === 'string' && payload.entityId);
      if (entityId) {
        await this.repo.insertBrowse({
          userId: event.userId ?? null,
          guestId: event.guestId ?? null,
          entityType,
          entityId,
          entitySlug: typeof payload.slug === 'string' ? payload.slug : null,
          label: typeof payload.label === 'string' ? payload.label : null,
          metadata: payload,
        });
      }
    }

    if (event.eventType === 'search.performed' && typeof payload.query === 'string') {
      await this.repo.insertSearch({
        userId: event.userId ?? null,
        guestId: event.guestId ?? null,
        query: payload.query,
        resultCount: typeof payload.resultCount === 'number' ? payload.resultCount : null,
      });
    }

    if (changed) {
      const personalizationScore = clampScore(
        preferredCategoryIds.length * 5 +
          preferredBrandIds.length * 5 +
          ageGroups.length * 10 +
          favoriteThemes.length * 8 +
          weight,
      );
      await this.repo.upsertProfile({
        userId: event.userId,
        guestId: event.guestId,
        preferredCategoryIds,
        preferredBrandIds,
        ageGroups,
        favoriteThemes,
        personalizationScore,
      });
    }
  }
}
