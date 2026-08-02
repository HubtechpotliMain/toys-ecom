import { aiApi } from './api';
import { getQueryErrorMessage } from './api-client';

export type SeoMetaField =
  | 'meta_title'
  | 'meta_description'
  | 'focus_keyword'
  | 'canonical_url'
  | 'og_title'
  | 'og_description'
  | 'robots'
  | 'twitter_card';

export const SEO_FULL_PACK: SeoMetaField[] = [
  'meta_title',
  'meta_description',
  'focus_keyword',
  'canonical_url',
  'og_title',
  'og_description',
  'robots',
  'twitter_card',
];

export type SeoGenerationResult = {
  productId: string;
  ok: boolean;
  message: string;
  metaTitle?: string;
  metaDescription?: string;
  focusKeyword?: string;
  canonicalUrl?: string;
  ogTitle?: string;
  ogDescription?: string;
  robots?: string;
  twitterCard?: string;
};

type JobOutput = { key: string; ok: boolean; error?: string; result?: unknown };

function metaFromSyncPayload(data: unknown): Omit<SeoGenerationResult, 'productId' | 'ok' | 'message'> {
  const payload = data as {
    history?: { metaTitle?: string | null; metaDescription?: string | null };
    metaTitle?: string;
    metaDescription?: string;
    focusKeyword?: string;
    canonicalUrl?: string;
    ogTitle?: string;
    ogDescription?: string;
    robots?: string;
    twitterCard?: string;
  } | null;
  return {
    metaTitle: payload?.history?.metaTitle ?? payload?.metaTitle ?? undefined,
    metaDescription: payload?.history?.metaDescription ?? payload?.metaDescription ?? undefined,
    focusKeyword: payload?.focusKeyword ?? undefined,
    canonicalUrl: payload?.canonicalUrl ?? undefined,
    ogTitle: payload?.ogTitle ?? undefined,
    ogDescription: payload?.ogDescription ?? undefined,
    robots: payload?.robots ?? undefined,
    twitterCard: payload?.twitterCard ?? undefined,
  };
}

async function pollBulkSeoJob(jobId: string, productIds: string[]): Promise<SeoGenerationResult[]> {
  for (let attempt = 0; attempt < 90; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 2_000));
    const statusRes = await aiApi.job(jobId);
    const job = statusRes.data as {
      status?: string;
      result?: { outputs?: JobOutput[] };
    } | null;
    const status = job?.status;
    if (status === 'completed' || status === 'failed' || status === 'dead_letter') {
      const outputs = job?.result?.outputs ?? [];
      return productIds.map((productId) => {
        const row = outputs.find((o) => o.key === productId);
        if (row) {
          const meta = row.ok ? metaFromSyncPayload(row.result) : {};
          return {
            productId,
            ok: row.ok,
            message: row.ok
              ? 'Draft generated — pending human approval'
              : row.error ?? 'Generation failed',
            ...meta,
          };
        }
        return { productId, ok: false, message: 'No result returned for this product' };
      });
    }
  }
  throw new Error('Bulk SEO job timed out. Check AI Platform → Jobs for status.');
}

/**
 * Generate SEO drafts for one or more products.
 * Default: full SEO pack (title, description, focus, OG, twitter, robots, canonical).
 */
export async function generateSeoForProducts(
  productIds: string[],
  fields: SeoMetaField[] = SEO_FULL_PACK,
): Promise<SeoGenerationResult[]> {
  if (!productIds.length) return [];

  if (productIds.length === 1) {
    const productId = productIds[0]!;
    try {
      const res = await aiApi.seoProductMeta({ productId, fields });
      const meta = metaFromSyncPayload(res.data);
      if (!meta.metaTitle && !meta.metaDescription) {
        return [{ productId, ok: false, message: 'AI returned empty SEO fields. Check API keys and try again.' }];
      }
      return [{
        productId,
        ok: true,
        message: 'Full SEO pack generated — review before save',
        ...meta,
      }];
    } catch (syncErr) {
      try {
        const jobRes = await aiApi.bulkSeoProductMeta({ productIds, fields });
        const jobId = (jobRes.data as { id?: string } | null)?.id;
        if (!jobId) throw syncErr;
        return pollBulkSeoJob(jobId, productIds);
      } catch (jobErr) {
        return [{
          productId,
          ok: false,
          message: getQueryErrorMessage(jobErr ?? syncErr),
        }];
      }
    }
  }

  const jobRes = await aiApi.bulkSeoProductMeta({ productIds, fields });
  const jobId = (jobRes.data as { id?: string } | null)?.id;
  if (!jobId) throw new Error('Failed to start bulk SEO job');
  return pollBulkSeoJob(jobId, productIds);
}
