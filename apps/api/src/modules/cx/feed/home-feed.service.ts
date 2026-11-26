import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import type { CardView } from '@repo/types';
import { CatalogRepository } from '../../catalog/catalog.repository';
import { CxRepository } from '../cx.repository';
import {
  affinityFromViews,
  buildHomeFeed,
  clampPageSize,
  daySeed,
  decodeCursor,
  encodeCursor,
  FEED_VERSION,
  type FeedPools,
} from './home-feed';

export interface HomeFeedPage {
  items: CardView[];
  /** Hand back to get the next page; null at the end of the shop. */
  nextCursor: string | null;
  total: number;
  /** True only when the order really leans on what THIS shopper viewed. The heading says "for you" only then. */
  personalised: boolean;
}

export interface HomeFeedRequest {
  cursor?: string;
  limit?: unknown;
  /** The storefront sends this only when the shopper has consented to personalisation. */
  personal: boolean;
  userId?: string;
  guestId?: string;
}

/** The whole catalogue is read for the pools; far above today's 768 products, and bounded. */
const POOL_LIMIT = 5000;
const POOLS_TTL_MS = 5 * 60 * 1000;
const PAGE_TTL_MS = 60 * 1000;
const AFFINITY_TTL_MS = 10 * 60 * 1000;
const MAX_LISTS = 300;
const MAX_PAGES = 400;
const MAX_VISITORS = 2000;
const VIEWS_READ = 40;

interface Timed<T> {
  value: T;
  at: number;
}

/** A small bounded map: the oldest entry goes when it is full. Nothing here can grow with traffic. */
function remember<T>(map: Map<string, Timed<T>>, key: string, value: T, max: number, now: number) {
  map.delete(key);
  map.set(key, { value, at: now });
  if (map.size > max) map.delete(map.keys().next().value as string);
}

/**
 * Serves the home feed in pages.
 *
 * Everything that makes a page is held in this process: the three sorted id
 * lists (rebuilt every five minutes), the ranked list for the day, and the
 * last minute's pages of the list everybody shares. Redis is deliberately
 * not in the path: it measured about 240 ms away from the API (Sept 2026),
 * twice this endpoint's whole budget.
 *
 * Reads the core catalogue tables only, plus one optional read of the
 * shopper's own viewing history. If that read fails (the CX tables have been
 * missing on a production database before), the shopper gets the shared
 * feed; the feed never fails because personalisation did.
 */
@Injectable()
export class HomeFeedService {
  private readonly logger = new Logger(HomeFeedService.name);
  private pools: (Timed<FeedPools> & { stamp: number }) | null = null;
  private building: Promise<Timed<FeedPools> & { stamp: number }> | null = null;
  private readonly lists = new Map<string, Timed<string[]>>();
  private readonly pages = new Map<string, Timed<HomeFeedPage>>();
  private readonly affinities = new Map<string, Timed<string[]>>();

  constructor(
    private readonly catalog: CatalogRepository,
    private readonly cx: CxRepository,
  ) {}

  async getPage(request: HomeFeedRequest, now: number = Date.now()): Promise<HomeFeedPage> {
    const limit = clampPageSize(request.limit);
    let seed = daySeed(new Date(now));
    let position = 0;
    if (request.cursor !== undefined) {
      const cursor = decodeCursor(request.cursor);
      if (!cursor) throw new BadRequestException('Invalid cursor');
      seed = cursor.s;
      position = cursor.p;
    }

    const pools = await this.getPools(now);
    const visitor = request.userId ?? request.guestId;
    const affinity = request.personal && visitor ? await this.affinityFor(request, pools.value, now) : [];
    const personalised = affinity.length > 0;

    const pageKey = `${seed}|${pools.stamp}|${position}|${limit}`;
    if (!personalised) {
      const cached = this.pages.get(pageKey);
      if (cached && now - cached.at < PAGE_TTL_MS) return cached.value;
    }

    // The shared list is one per day. A personal one also shuffles its
    // exploration part per shopper, so two people do not see one order.
    const listKey = personalised ? `${seed}|${pools.stamp}|${visitor}|${affinity.join(',')}` : `${seed}|${pools.stamp}`;
    let ids = this.lists.get(listKey)?.value;
    if (!ids) {
      ids = buildHomeFeed(pools.value, {
        seed: personalised ? `${seed}:${visitor}` : seed,
        affinityCategories: affinity,
      });
      remember(this.lists, listKey, ids, MAX_LISTS, now);
    }

    const slice = ids.slice(position, position + limit);
    const end = position + slice.length;
    const page: HomeFeedPage = {
      items: await this.hydrate(slice),
      nextCursor: slice.length > 0 && end < ids.length ? encodeCursor({ v: FEED_VERSION, s: seed, p: end }) : null,
      total: ids.length,
      personalised,
    };
    if (!personalised) remember(this.pages, pageKey, page, MAX_PAGES, now);
    return page;
  }

  /** Card fields for the ids, in feed order; a product removed since the list was built is simply left out. */
  private async hydrate(ids: string[]): Promise<CardView[]> {
    if (!ids.length) return [];
    const rank = new Map(ids.map((id, i) => [id, i]));
    const rows = (await this.catalog.listProducts({ productIds: ids, limit: ids.length, offset: 0 })).sort(
      (a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity),
    );
    return this.catalog.mapToCardViews(rows);
  }

  private async getPools(now: number) {
    if (this.pools && now - this.pools.at < POOLS_TTL_MS) return this.pools;
    // One rebuild at a time; while it runs, everyone else keeps the previous pools.
    if (!this.building) {
      this.building = this.buildPools(now)
        .then((built) => (this.pools = built))
        .finally(() => {
          this.building = null;
        });
    }
    if (this.pools) {
      this.building.catch((err) => this.logger.warn(`Home feed pools rebuild failed, serving the previous ones: ${String(err)}`));
      return this.pools;
    }
    return this.building;
  }

  private async buildPools(now: number): Promise<Timed<FeedPools> & { stamp: number }> {
    const all = { limit: POOL_LIMIT, offset: 0 };
    const [trending, fresh, deals, available] = await Promise.all([
      this.catalog.listProducts({ ...all, sort: 'popular' }),
      this.catalog.listProducts(all),
      this.catalog.listProducts({ ...all, sort: 'discount' }),
      this.catalog.listProducts({ ...all, inStockOnly: true }),
    ]);
    return {
      at: now,
      // Part of every cache key below: a new set of pools never mixes with pages of the old one.
      stamp: now,
      value: {
        trending: trending.map((r) => r.id),
        fresh: fresh.map((r) => r.id),
        deals: deals.map((r) => r.id),
        categoryOf: new Map(trending.map((r) => [r.id, r.categoryId ?? null])),
        inStock: new Set(available.map((r) => r.id)),
      },
    };
  }

  private async affinityFor(request: HomeFeedRequest, pools: FeedPools, now: number): Promise<string[]> {
    const key = request.userId ? `u:${request.userId}` : `g:${request.guestId}`;
    const cached = this.affinities.get(key);
    if (cached && now - cached.at < AFFINITY_TTL_MS) return cached.value;
    let affinity: string[] = [];
    try {
      const views = await this.cx.listBrowse({
        userId: request.userId,
        guestId: request.userId ? undefined : request.guestId,
        entityType: 'product',
        limit: VIEWS_READ,
      });
      affinity = affinityFromViews(
        views.map((v) => v.entityId),
        pools.categoryOf,
      );
    } catch (err) {
      this.logger.warn(`Home feed: viewing history unavailable, serving the shared feed: ${String(err)}`);
    }
    remember(this.affinities, key, affinity, MAX_VISITORS, now);
    return affinity;
  }
}
