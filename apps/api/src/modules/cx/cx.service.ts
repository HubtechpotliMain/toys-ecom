import { Injectable } from '@nestjs/common';
import { WishlistService } from '../wishlist/wishlist.service';
import { LoyaltyService } from '../loyalty/loyalty.service';
import { CxRepository } from './cx.repository';
import { ProfileEngineService } from './engines/profile-engine.service';
import { CxPersonalizationEngineService } from './engines/personalization-engine.service';
import { RecommendationGatewayService } from './engines/recommendation-gateway.service';
import { CompareEngineService } from './engines/compare-engine.service';
import { BrowsingHistoryEngineService } from './engines/browsing-history-engine.service';
import { HomepageEngineService } from './engines/homepage-engine.service';
import { SmartCollectionEngineService } from './engines/smart-collection-engine.service';
import { GiftFinderGatewayService } from './engines/gift-finder-gateway.service';
import { AssistantGatewayService } from './engines/assistant-gateway.service';
import { CxAnalyticsEngineService } from './engines/cx-analytics-engine.service';
import { CxEventPublisher } from './events/cx-event.publisher';
import type { GiftFinderAnswers } from './engines/gift-finder-gateway.service';

@Injectable()
export class CxService {
  constructor(
    private readonly repo: CxRepository,
    private readonly profiles: ProfileEngineService,
    private readonly personalization: CxPersonalizationEngineService,
    private readonly recommendations: RecommendationGatewayService,
    private readonly compare: CompareEngineService,
    private readonly browsing: BrowsingHistoryEngineService,
    private readonly homepage: HomepageEngineService,
    private readonly smartCollections: SmartCollectionEngineService,
    private readonly giftFinderGw: GiftFinderGatewayService,
    private readonly assistant: AssistantGatewayService,
    private readonly analytics: CxAnalyticsEngineService,
    private readonly events: CxEventPublisher,
    private readonly wishlist: WishlistService,
    private readonly loyalty: LoyaltyService,
  ) {}

  getOverview(days = 30) {
    return this.repo.overviewStats(days);
  }

  getProfile(userId?: string, guestId?: string) {
    return this.profiles.getProfile(userId, guestId);
  }

  updateProfile(identity: { userId?: string; guestId?: string }, patch: Parameters<ProfileEngineService['updateProfile']>[1]) {
    return this.profiles.updateProfile(identity, patch);
  }

  async getPreferences(userId: string) {
    let [prefs] = await this.repo.findPreferences(userId);
    if (!prefs) {
      [prefs] = await this.repo.upsertPreferences(userId, {});
    }
    return prefs;
  }

  async updatePreferences(userId: string, patch: Record<string, unknown>) {
    const [updated] = await this.repo.upsertPreferences(userId, patch);
    this.events.emit({
      eventType: 'preferences.updated',
      userId,
      payload: patch,
    });
    if (typeof patch.marketingEmail === 'boolean') {
      await this.repo.insertConsentAudit({
        userId,
        consentType: 'marketing',
        granted: patch.marketingEmail,
        source: 'preferences',
      });
    }
    return updated;
  }

  getRecommendations(
    strategy: string,
    opts: {
      productId?: string;
      userId?: string;
      guestId?: string;
      brandId?: string;
      limit?: number;
      cartProductIds?: string[];
      searchQuery?: string;
    },
  ) {
    return this.recommendations.getRecommendations(strategy, opts);
  }

  trackRecommendationClick(opts: {
    block: string;
    productId: string;
    userId?: string;
    guestId?: string;
    brandId?: string;
    position?: number;
    surface?: string;
  }) {
    this.events.emit({
      eventType: 'recommendation.clicked',
      userId: opts.userId,
      guestId: opts.guestId,
      brandId: opts.brandId,
      payload: opts,
    });
    return this.recommendations.trackClick(opts);
  }

  // Wishlist — compose existing module
  listWishlist(userId: string, guestId?: string) {
    return this.wishlist.list(userId, guestId);
  }

  addWishlist(userId: string, variantId: string, guestId?: string) {
    this.events.emit({ eventType: 'wishlist.added', userId, guestId, payload: { variantId } });
    return this.wishlist.add(variantId, userId, guestId);
  }

  removeWishlist(userId: string, itemId: string, guestId?: string) {
    this.events.emit({ eventType: 'wishlist.removed', userId, guestId, payload: { itemId } });
    return this.wishlist.remove(itemId, userId, guestId);
  }

  moveWishlistToCart(userId: string, itemId: string, guestId?: string) {
    return this.wishlist.moveToCart(itemId, userId, guestId);
  }

  // Compare
  listCompare(userId?: string, guestId?: string) {
    return this.compare.list(userId, guestId);
  }

  addCompare(productId: string, userId?: string, guestId?: string) {
    return this.compare.add(productId, userId, guestId);
  }

  removeCompare(productId: string, userId?: string, guestId?: string) {
    return this.compare.remove(productId, userId, guestId);
  }

  clearCompare(userId?: string, guestId?: string) {
    return this.compare.clear(userId, guestId);
  }

  exportCompare(userId?: string, guestId?: string) {
    return this.compare.exportComparison(userId, guestId);
  }

  // Recent / browsing
  trackBrowse(
    entityType: string,
    entityId: string,
    opts: { userId?: string; guestId?: string; entitySlug?: string; label?: string; metadata?: Record<string, unknown> },
  ) {
    return this.browsing.track(entityType, entityId, opts);
  }

  listRecent(opts: { userId?: string; guestId?: string; entityType?: string; limit?: number }) {
    return this.browsing.list(opts);
  }

  trackSearch(query: string, opts: { userId?: string; guestId?: string; resultCount?: number }) {
    return this.browsing.trackSearch(query, opts);
  }

  listSearches(opts: { userId?: string; guestId?: string; limit?: number }) {
    return this.browsing.listSearches(opts);
  }

  // Homepage + smart collections
  getHomepage(opts: { userId?: string; guestId?: string; brandId?: string }) {
    return this.homepage.getPersonalizedHomepage(opts);
  }

  listSmartCollections() {
    return this.smartCollections.listCollections();
  }

  getSmartCollection(slug: string, opts: { userId?: string; guestId?: string; limit?: number }) {
    return this.smartCollections.getCollection(slug, opts);
  }

  // Gift finder + assistant
  recommendGifts(answers: GiftFinderAnswers, opts: { userId?: string; guestId?: string }) {
    return this.giftFinderGw.recommend(answers, opts);
  }

  assistantChat(
    message: string,
    opts: {
      userId?: string;
      guestId?: string;
      context?: string;
      intent?: 'gift' | 'toy_finder' | 'age' | 'budget' | 'learning' | 'festival' | 'birthday' | 'compare' | 'general';
    },
  ) {
    return this.assistant.chat(message, opts);
  }

  // Loyalty experience (compose)
  async loyaltyExperience(userId: string) {
    const balance = await this.loyalty.getBalance(userId);
    const profile = await this.profiles.getProfile(userId);
    return {
      ...balance,
      engagementScore: profile?.engagementScore ?? 0,
      personalizationScore: profile?.personalizationScore ?? 0,
      rewardSuggestions: [
        'Redeem points on STEM toys',
        'Birthday bonus unlocks soon',
        'Refer a friend for bonus points',
      ],
    };
  }

  // Saved filters
  listSavedFilters(userId: string) {
    return this.repo.listSavedFilters(userId);
  }

  createSavedFilter(userId: string, name: string, filterPayload: Record<string, unknown>, isDefault?: boolean) {
    return this.repo.createSavedFilter(userId, name, filterPayload, isDefault);
  }

  deleteSavedFilter(userId: string, id: string) {
    return this.repo.deleteSavedFilter(userId, id);
  }

  // Analytics + admin
  getAnalytics(days = 30) {
    return this.analytics.getDashboard(days);
  }

  listEvents(limit = 50, eventType?: string) {
    return this.analytics.listEvents(limit, eventType);
  }

  listRules() {
    return this.repo.listRules();
  }

  upsertRule(data: {
    slug: string;
    name: string;
    ruleType: string;
    priority?: number;
    isActive?: boolean;
    conditions?: Record<string, unknown>;
    actions?: Record<string, unknown>;
  }) {
    return this.repo.upsertRule(data);
  }

  trackEvent(event: {
    eventType: string;
    userId?: string;
    guestId?: string;
    sessionId?: string;
    payload?: Record<string, unknown>;
  }) {
    return this.events.publish(event);
  }
}
