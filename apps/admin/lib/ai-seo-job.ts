import { aiApi } from './api';
import { getQueryErrorMessage } from './api-client';

export type SeoMetaField = 'meta_title' | 'meta_description';

export type SeoGenerationResult = {
  productId: string;
  ok: boolean;
  message: string;
  metaTitle?: string;
  metaDescription?: string;
};

type JobOutput = { key: string; ok: boolean; error?: string; result?: unknown };

function metaFromSyncPayload(data: unknown): { metaTitle?: string; metaDescription?: string } {
  const payload = data as {
    history?: { metaTitle?: string | null; metaDescription?: string | null };
    metaTitle?: string;
    metaDescription?: string;
  } | null;
  return {
    metaTitle: payload?.history?.metaTitle ?? payload?.metaTitle ?? undefined,
    metaDescription: payload?.history?.metaDescription ?? payload?.metaDescription ?? undefined,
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
            metaTitle: meta.metaTitle,
            metaDescription: meta.metaDescription,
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
 * Uses async bulk job (fast enqueue, no Vercel proxy timeout) for 2+ products;
 * single-product tries sync first, then falls back to job queue.
 */
export async function generateSeoForProducts(
  productIds: string[],
  fields: SeoMetaField[] = ['meta_title', 'meta_description'],
): Promise<SeoGenerationResult[]> {
  if (!productIds.length) return [];

  if (productIds.length === 1) {
    const productId = productIds[0]!;
    try {
      const res = await aiApi.seoProductMeta({ productId, fields });
      const { metaTitle, metaDescription } = metaFromSyncPayload(res.data);
      if (!metaTitle && !metaDescription) {
        return [{ productId, ok: false, message: 'AI returned empty SEO fields. Check API keys and try again.' }];
      }
      return [{
        productId,
        ok: true,
        message: 'Draft generated — pending human approval',
        metaTitle: metaTitle ?? undefined,
        metaDescription: metaDescription ?? undefined,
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
