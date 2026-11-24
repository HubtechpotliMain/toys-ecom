import { Inject, Injectable, Logger } from '@nestjs/common';
import { eq, inArray } from 'drizzle-orm';
import type { createDatabase } from '@repo/database';
import { mediaAssets, mediaVariants } from '@repo/database';
import type { ImageVariantMap, ImageVariantType } from '@repo/types';
import { IMAGE_VARIANT_TYPES } from '@repo/types';
import { DRIZZLE } from '../../common/constants';
import { attachUploadVariants, collectUploadUrls } from './media-url-variants';

const VARIANT_TYPES = new Set<string>(IMAGE_VARIANT_TYPES);
const TTL_MS = 60_000;
const MAX_ENTRIES = 2_000;
/** Keep the IN list bounded; a homepage payload has ~120 upload URLs. */
const MAX_URLS_PER_PAYLOAD = 400;

/**
 * Looks up the DAM renditions of upload URLs embedded in public CMS payloads
 * (category tiles, age groups, banners) and attaches them as `…Variants`
 * siblings. See media-url-variants.ts for why.
 *
 * One query per payload (media_assets ⋈ media_variants on the URL list),
 * memoised in-process for 60 s, including "no renditions" answers, so a burst
 * of storefront renders costs one round trip. A lookup failure never fails
 * the request: the payload is returned unchanged.
 */
@Injectable()
export class MediaVariantsLookupService {
  private readonly logger = new Logger(MediaVariantsLookupService.name);
  private readonly memo = new Map<string, { at: number; variants: ImageVariantMap | null }>();

  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}

  async withVariants<T>(payload: T): Promise<T> {
    try {
      const urls = [...collectUploadUrls(payload)].slice(0, MAX_URLS_PER_PAYLOAD);
      if (urls.length === 0) return payload;
      const map = await this.lookup(urls);
      return attachUploadVariants(payload, map);
    } catch (err) {
      this.logger.warn(`media variants lookup skipped: ${err instanceof Error ? err.message : String(err)}`);
      return payload;
    }
  }

  async lookup(urls: string[]): Promise<Map<string, ImageVariantMap>> {
    const now = Date.now();
    const out = new Map<string, ImageVariantMap>();
    const missing: string[] = [];
    for (const url of urls) {
      const hit = this.memo.get(url);
      if (hit && now - hit.at < TTL_MS) {
        if (hit.variants) out.set(url, hit.variants);
      } else {
        missing.push(url);
      }
    }
    if (missing.length === 0) return out;

    const rows = await this.drizzle.db
      .select({
        assetUrl: mediaAssets.publicUrl,
        variantType: mediaVariants.variantType,
        variantUrl: mediaVariants.publicUrl,
      })
      .from(mediaVariants)
      .innerJoin(mediaAssets, eq(mediaAssets.id, mediaVariants.assetId))
      .where(inArray(mediaAssets.publicUrl, missing));

    const found = new Map<string, ImageVariantMap>();
    for (const r of rows) {
      if (!r.assetUrl || !r.variantUrl || !VARIANT_TYPES.has(r.variantType)) continue;
      const m = found.get(r.assetUrl) ?? {};
      m[r.variantType as ImageVariantType] = r.variantUrl;
      found.set(r.assetUrl, m);
    }

    if (this.memo.size > MAX_ENTRIES) this.memo.clear();
    for (const url of missing) {
      const v = found.get(url) ?? null;
      this.memo.set(url, { at: now, variants: v });
      if (v) out.set(url, v);
    }
    return out;
  }
}
